"""Экспорт эндпоинтов Django/DRF с комментариями и docstrings в Markdown-файл."""

from __future__ import annotations

import argparse
import ast
import io
import tokenize
from dataclasses import dataclass, field
from pathlib import Path

HTTP_METHODS = frozenset({"get", "post", "put", "patch", "delete", "head", "options"})
VIEWSET_ACTIONS: dict[str, tuple[str, str]] = {
    "list": ("GET", ""),
    "create": ("POST", ""),
    "retrieve": ("GET", "{id}/"),
    "update": ("PUT", "{id}/"),
    "partial_update": ("PATCH", "{id}/"),
    "destroy": ("DELETE", "{id}/"),
}
MODEL_VIEWSET_METHODS = ("list", "create", "retrieve", "update", "partial_update", "destroy")
READONLY_VIEWSET_METHODS = ("list", "retrieve")
SKIP_DIRS = frozenset(
    {
        "__pycache__",
        ".venv",
        "venv",
        ".git",
        ".pytest_cache",
        ".ruff_cache",
        "migrations",
        "node_modules",
    }
)


@dataclass
class MethodDoc:
    """Извлечённая документация метода представления или функции."""

    name: str
    http_methods: list[str]
    docstring: str
    comments: list[str]
    line: int
    detail_suffix: str = ""


@dataclass
class ViewInfo:
    """Извлечённые метаданные классового или функционального представления."""

    name: str
    module: str
    file_path: Path
    line: int
    kind: str  # "class" или "function"
    bases: list[str] = field(default_factory=list)
    docstring: str = ""
    comments: list[str] = field(default_factory=list)
    permissions: list[str] = field(default_factory=list)
    methods: dict[str, MethodDoc] = field(default_factory=dict)


@dataclass
class RouteEntry:
    """Отдельный URL-шаблон или регистрация в роутере до разрешения префиксов."""

    raw_path: str
    name: str
    target_kind: str  # "view", "include_module", "include_router", "router_register" или "external"
    target_module: str = ""
    target_symbol: str = ""
    comments: list[str] = field(default_factory=list)
    source_file: Path | None = None
    line: int = 0


@dataclass
class ResolvedEndpoint:
    """Полностью разрешённый эндпоинт, готовый к экспорту в Markdown."""

    group: str
    http_method: str
    full_path: str
    url_name: str
    view_label: str
    source_location: str
    permissions: list[str]
    comments: list[str]
    class_docstring: str
    method_docstring: str


def collect_python_files(root_dir: Path) -> list[Path]:
    """
    Рекурсивно собирает `.py`-файлы в `root_dir`, пропуская исключённые директории.

    Args:
        root_dir (Path): Корневая директория для рекурсивного поиска Python-файлов.

    Returns:
        list[Path]: Отсортированный список найденных путей к `.py`-файлам.
    """
    py_files: list[Path] = []
    for path in sorted(root_dir.rglob("*.py")):
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        py_files.append(path)
    return py_files


def extract_comments_by_line(source: str) -> dict[int, str]:
    """
    Строит словарь соответствия номеров строк (с 1) очищенному тексту `#`-комментариев.

    Args:
        source (str): Исходный текст Python-модуля для токенизации.

    Returns:
        dict[int, str]: Словарь `номер строки -> непустой текст комментария`.
    """
    comments: dict[int, str] = {}
    try:
        tokens = tokenize.generate_tokens(io.StringIO(source).readline)
        for tok_type, tok_string, start, _, _ in tokens:
            if tok_type == tokenize.COMMENT:
                text = tok_string.lstrip("#").strip()
                if text:
                    comments[start[0]] = text
    except tokenize.TokenError:
        pass
    return comments


def extract_leading_comments(comments_by_line: dict[int, str], start_line: int) -> list[str]:
    """
    Собирает непрерывный блок `#`-комментариев непосредственно перед `start_line`.

    Args:
        comments_by_line (dict[int, str]): Словарь номеров строк и текстов комментариев.
        start_line (int): Номер первой строки целевого узла AST (с 1).

    Returns:
        list[str]: Список предшествующих комментариев в порядке сверху вниз.
    """
    collected: list[str] = []
    line = start_line - 1
    while line in comments_by_line:
        collected.append(comments_by_line[line])
        line -= 1
    collected.reverse()
    return collected


def node_start_line(node: ast.AST) -> int:
    """
    Возвращает номер первой строки узла AST с учётом его декораторов.

    Args:
        node (ast.AST): Узел AST, для которого определяется начальная строка.

    Returns:
        int: Номер начальной строки узла или его первого декоратора (с 1).
    """
    decorators = getattr(node, "decorator_list", None)
    if decorators:
        return min(dec.lineno for dec in decorators)
    return getattr(node, "lineno", 1)


def expr_to_name(node: ast.AST) -> str:
    """
    Преобразует выражение AST (`Name`, `Attribute`, `Call`) в строку с точками.

    Args:
        node (ast.AST): Узел выражения AST для форматирования.

    Returns:
        str: Строковое имя символа через точку или пустая строка при неподдерживаемом узле.
    """
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        prefix = expr_to_name(node.value)
        return f"{prefix}.{node.attr}" if prefix else node.attr
    if isinstance(node, ast.Call):
        return expr_to_name(node.func)
    if isinstance(node, ast.Subscript):
        return expr_to_name(node.value)
    return ""


def extract_string_literal(node: ast.AST | None) -> str | None:
    """
    Извлекает значение строковой константы из узла AST.

    Args:
        node (ast.AST | None): Проверяемый узел AST.

    Returns:
        str | None: Значение строки, если `node` является строковым литералом, иначе `None`.
    """
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    return None


def extract_permission_names(class_node: ast.ClassDef) -> list[str]:
    """
    Извлекает классы из статически заданного атрибута `permission_classes` класса.

    Args:
        class_node (ast.ClassDef): Узел определения класса AST.

    Returns:
        list[str]: Список имён классов прав доступа DRF.
    """
    for stmt in class_node.body:
        if not isinstance(stmt, ast.Assign):
            continue
        if not any(isinstance(t, ast.Name) and t.id == "permission_classes" for t in stmt.targets):
            continue
        if isinstance(stmt.value, (ast.Tuple, ast.List)):
            names = [expr_to_name(elt) for elt in stmt.value.elts]
            return [name for name in names if name]
    return []


def extract_api_view_methods(func_node: ast.FunctionDef | ast.AsyncFunctionDef) -> list[str] | None:
    """
    Извлекает HTTP-методы из декоратора DRF `@api_view` на функции.

    Args:
        func_node (ast.FunctionDef | ast.AsyncFunctionDef): Узел функции AST.

    Returns:
        list[str] | None: Список HTTP-методов в верхнем регистре или `None`.
    """
    for dec in func_node.decorator_list:
        if isinstance(dec, ast.Call) and expr_to_name(dec.func).endswith("api_view"):
            if dec.args and isinstance(dec.args[0], (ast.List, ast.Tuple)):
                methods = [
                    str(elt.value).upper()
                    for elt in dec.args[0].elts
                    if isinstance(elt, ast.Constant) and isinstance(elt.value, str)
                ]
                return methods or ["GET"]
            return ["GET"]
        if isinstance(dec, ast.Name) and dec.id == "api_view":
            return ["GET"]
    return None


def extract_action_decorator(
    func_node: ast.FunctionDef | ast.AsyncFunctionDef,
) -> tuple[list[str], str] | None:
    """
    Извлекает пару `(http_methods, url_path)` из декоратора DRF `@action(...)`.

    Args:
        func_node (ast.FunctionDef | ast.AsyncFunctionDef): Узел метода AST.

    Returns:
        tuple[list[str], str] | None: Разрешённые HTTP-методы и относительный путь
            действия, либо `None`, если декоратор `@action` отсутствует.
    """
    for dec in func_node.decorator_list:
        if not isinstance(dec, ast.Call):
            continue
        if not expr_to_name(dec.func).endswith("action"):
            continue
        methods = ["GET"]
        detail = False
        url_path = func_node.name.replace("_", "-")
        for kw in dec.keywords:
            if kw.arg == "methods" and isinstance(kw.value, (ast.List, ast.Tuple)):
                parsed = [
                    str(elt.value).upper()
                    for elt in kw.value.elts
                    if isinstance(elt, ast.Constant) and isinstance(elt.value, str)
                ]
                if parsed:
                    methods = parsed
            elif kw.arg == "detail" and isinstance(kw.value, ast.Constant):
                detail = bool(kw.value.value)
            elif kw.arg == "url_path":
                val = extract_string_literal(kw.value)
                if val is not None:
                    url_path = val
        prefix = "{id}/" if detail else ""
        return methods, f"{prefix}{url_path}/"
    return None


def module_names_for_file(file_path: Path, root_dir: Path) -> list[str]:
    """
    Вычисляет возможные имена модуля с точками для `file_path` относительно `root_dir`.

    Args:
        file_path (Path): Путь к исходному Python-файлу.
        root_dir (Path): Корневая директория для построения относительного имени модуля.

    Returns:
        list[str]: Список кандидатов имени модуля (включая префикс `src.` при необходимости).
    """
    rel = file_path.relative_to(root_dir)
    parts = list(rel.parts)
    if parts[-1] == "__init__.py":
        parts = parts[:-1]
    else:
        parts[-1] = parts[-1][:-3]
    if not parts:
        return []
    dotted = ".".join(parts)
    candidates = [dotted]
    if root_dir.name == "src" and not dotted.startswith("src."):
        candidates.append(f"src.{dotted}")
    return candidates


def parse_views_in_file(
    file_path: Path,
    tree: ast.Module,
    comments_by_line: dict[int, str],
    module_name: str,
) -> list[ViewInfo]:
    """
    Извлекает классовые и функциональные представления из разобранного модуля Python.

    Args:
        file_path (Path): Путь к исходному файлу модуля.
        tree (ast.Module): Разобранное AST модуля.
        comments_by_line (dict[int, str]): Словарь номеров строк и комментариев.
        module_name (str): Основное имя модуля с точками для найденных представлений.

    Returns:
        list[ViewInfo]: Метаданные всех представлений, обнаруженных в модуле.
    """
    views: list[ViewInfo] = []

    for node in tree.body:
        if isinstance(node, ast.ClassDef):
            bases = [expr_to_name(base) for base in node.bases]
            class_doc = ast.get_docstring(node, clean=True) or ""
            class_comments = extract_leading_comments(comments_by_line, node_start_line(node))
            permissions = extract_permission_names(node)

            methods: dict[str, MethodDoc] = {}
            for item in node.body:
                if not isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    continue
                lower_name = item.name.lower()
                action_meta = extract_action_decorator(item)
                if lower_name in HTTP_METHODS:
                    http_methods = [lower_name.upper()]
                    detail_suffix = ""
                elif lower_name in VIEWSET_ACTIONS:
                    http_method, detail_suffix = VIEWSET_ACTIONS[lower_name]
                    http_methods = [http_method]
                elif action_meta is not None:
                    http_methods, detail_suffix = action_meta
                else:
                    continue

                methods[item.name] = MethodDoc(
                    name=item.name,
                    http_methods=http_methods,
                    docstring=ast.get_docstring(item, clean=True) or "",
                    comments=extract_leading_comments(comments_by_line, node_start_line(item)),
                    line=item.lineno,
                    detail_suffix=detail_suffix,
                )

            views.append(
                ViewInfo(
                    name=node.name,
                    module=module_name,
                    file_path=file_path,
                    line=node.lineno,
                    kind="class",
                    bases=[b for b in bases if b],
                    docstring=class_doc,
                    comments=class_comments,
                    permissions=permissions,
                    methods=methods,
                )
            )

        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            api_methods = extract_api_view_methods(node)
            first_arg = node.args.args[0].arg if node.args.args else ""
            if api_methods is None and first_arg != "request":
                continue

            views.append(
                ViewInfo(
                    name=node.name,
                    module=module_name,
                    file_path=file_path,
                    line=node.lineno,
                    kind="function",
                    docstring=ast.get_docstring(node, clean=True) or "",
                    comments=extract_leading_comments(comments_by_line, node_start_line(node)),
                    methods={
                        node.name: MethodDoc(
                            name=node.name,
                            http_methods=api_methods or ["GET"],
                            docstring=ast.get_docstring(node, clean=True) or "",
                            comments=[],
                            line=node.lineno,
                        )
                    },
                )
            )

    return views


def build_import_map(tree: ast.Module) -> dict[str, tuple[str, str]]:
    """
    Сопоставляет локальные импортированные имена с парой `(module_path, original_symbol)`.

    Args:
        tree (ast.Module): Разобранное AST модуля, импорты которого анализируются.

    Returns:
        dict[str, tuple[str, str]]: Таблица поиска от локального алиаса к модулю и символу.
    """
    imports: dict[str, tuple[str, str]] = {}
    for node in tree.body:
        if isinstance(node, ast.ImportFrom) and node.module:
            for alias in node.names:
                local_name = alias.asname or alias.name
                imports[local_name] = (node.module, alias.name)
        elif isinstance(node, ast.Import):
            for alias in node.names:
                local_name = alias.asname or alias.name.split(".")[0]
                imports[local_name] = (alias.name, alias.name)
    return imports


def resolve_symbol(
    symbol_expr: str,
    current_module: str,
    imports: dict[str, tuple[str, str]],
) -> tuple[str, str]:
    """
    Разрешает имя выражения в пару `(module_path, symbol_name)`.

    Args:
        symbol_expr (str): Строковое выражение с точками, ссылающееся на view или модуль.
        current_module (str): Имя текущего модуля, содержащего выражение.
        imports (dict[str, tuple[str, str]]): Карта импортов из `build_import_map`.

    Returns:
        tuple[str, str]: Разрешённая пара `(module_path, symbol_name)`.
    """
    if not symbol_expr:
        return current_module, ""
    root_name = symbol_expr.split(".")[0]
    if root_name in imports:
        mod, orig = imports[root_name]
        if "." in symbol_expr:
            suffix = symbol_expr.split(".", 1)[1]
            return f"{mod}.{suffix}" if orig == root_name else mod, suffix
        return mod, orig
    return current_module, symbol_expr


def parse_route_call(
    call_node: ast.Call,
    current_module: str,
    imports: dict[str, tuple[str, str]],
    comments_by_line: dict[int, str],
    file_path: Path,
) -> RouteEntry | None:
    """
    Разбирает вызов `path(...)` или `re_path(...)` в объект `RouteEntry`.

    Args:
        call_node (ast.Call): Узел вызова AST внутри `urlpatterns`.
        current_module (str): Имя текущего модуля конфигурации URL.
        imports (dict[str, tuple[str, str]]): Карта импортов для разрешения символов.
        comments_by_line (dict[int, str]): Словарь номеров строк и комментариев.
        file_path (Path): Путь к файлу, в котором объявлен маршрут.

    Returns:
        RouteEntry | None: Разобранная запись маршрута или `None`, если вызов не маршрут.
    """
    func_name = expr_to_name(call_node.func).split(".")[-1]
    if func_name not in {"path", "re_path", "url"} or len(call_node.args) < 2:
        return None

    raw_path = extract_string_literal(call_node.args[0])
    if raw_path is None:
        return None

    url_name = ""
    for kw in call_node.keywords:
        if kw.arg == "name":
            url_name = extract_string_literal(kw.value) or ""

    comments = extract_leading_comments(comments_by_line, call_node.lineno)
    target_node = call_node.args[1]

    # Вариант 1: include("app.urls") или include(router.urls)
    if (
        isinstance(target_node, ast.Call)
        and expr_to_name(target_node.func).endswith("include")
        and target_node.args
    ):
        inc_arg = target_node.args[0]
        inc_mod = extract_string_literal(inc_arg)
        if inc_mod is not None:
            return RouteEntry(
                raw_path=raw_path,
                name=url_name,
                target_kind="include_module",
                target_module=inc_mod,
                comments=comments,
                source_file=file_path,
                line=call_node.lineno,
            )
        inc_expr = expr_to_name(inc_arg)
        if inc_expr.endswith(".urls"):
            return RouteEntry(
                raw_path=raw_path,
                name=url_name,
                target_kind="include_router",
                target_module=current_module,
                target_symbol=inc_expr.split(".")[0],
                comments=comments,
                source_file=file_path,
                line=call_node.lineno,
            )

    # Вариант 2: ViewClass.as_view(...)
    if (
        isinstance(target_node, ast.Call)
        and isinstance(target_node.func, ast.Attribute)
        and target_node.func.attr == "as_view"
    ):
        view_expr = expr_to_name(target_node.func.value)
        mod, sym = resolve_symbol(view_expr, current_module, imports)
        return RouteEntry(
            raw_path=raw_path,
            name=url_name,
            target_kind="view",
            target_module=mod,
            target_symbol=sym,
            comments=comments,
            source_file=file_path,
            line=call_node.lineno,
        )

    # Вариант 3: функциональное представление или атрибут (например, admin.site.urls)
    target_expr = expr_to_name(target_node)
    if target_expr:
        mod, sym = resolve_symbol(target_expr, current_module, imports)
        return RouteEntry(
            raw_path=raw_path,
            name=url_name,
            target_kind="view",
            target_module=mod,
            target_symbol=sym,
            comments=comments,
            source_file=file_path,
            line=call_node.lineno,
        )

    return None


def parse_urls_in_file(
    file_path: Path,
    tree: ast.Module,
    comments_by_line: dict[int, str],
    current_module: str,
) -> tuple[list[RouteEntry], dict[str, list[RouteEntry]]]:
    """
    Извлекает записи `urlpatterns` и регистрации DRF `router.register(...)` из модуля.

    Args:
        file_path (Path): Путь к исходному файлу конфигурации URL.
        tree (ast.Module): Разобранное AST модуля.
        comments_by_line (dict[int, str]): Словарь номеров строк и комментариев.
        current_module (str): Имя текущего URL-модуля с точками.

    Returns:
        tuple[list[RouteEntry], dict[str, list[RouteEntry]]]: Пара из маршрутов
            `urlpatterns` и регистраций DRF-роутеров, сгруппированных по имени переменной.
    """
    imports = build_import_map(tree)
    routes: list[RouteEntry] = []
    router_routes: dict[str, list[RouteEntry]] = {}

    for node in tree.body:
        # Регистрация ViewSet через router.register("prefix", ViewSet, basename="...")
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Call):
            call = node.value
            if isinstance(call.func, ast.Attribute) and call.func.attr == "register":
                router_var = expr_to_name(call.func.value)
                if len(call.args) >= 2:
                    prefix = extract_string_literal(call.args[0])
                    viewset_expr = expr_to_name(call.args[1])
                    if prefix is not None and viewset_expr:
                        basename = ""
                        for kw in call.keywords:
                            if kw.arg == "basename":
                                basename = extract_string_literal(kw.value) or ""
                        mod, sym = resolve_symbol(viewset_expr, current_module, imports)
                        entry = RouteEntry(
                            raw_path=prefix,
                            name=basename,
                            target_kind="router_register",
                            target_module=mod,
                            target_symbol=sym,
                            comments=extract_leading_comments(comments_by_line, node.lineno),
                            source_file=file_path,
                            line=node.lineno,
                        )
                        router_routes.setdefault(router_var, []).append(entry)

        # Объявление urlpatterns списком, через += или присваиванием router.urls
        target_name = ""
        value_node: ast.AST | None = None
        if isinstance(node, ast.Assign):
            if any(isinstance(t, ast.Name) and t.id == "urlpatterns" for t in node.targets):
                target_name = "urlpatterns"
                value_node = node.value
        elif (
            isinstance(node, (ast.AugAssign, ast.AnnAssign))
            and isinstance(node.target, ast.Name)
            and node.target.id == "urlpatterns"
        ):
            target_name = "urlpatterns"
            value_node = node.value

        if target_name == "urlpatterns" and value_node is not None:
            if isinstance(value_node, (ast.List, ast.Tuple)):
                for elt in value_node.elts:
                    if isinstance(elt, ast.Call):
                        parsed = parse_route_call(
                            elt, current_module, imports, comments_by_line, file_path
                        )
                        if parsed is not None:
                            routes.append(parsed)
            elif isinstance(value_node, ast.Attribute) and value_node.attr == "urls":
                router_var = expr_to_name(value_node.value)
                routes.append(
                    RouteEntry(
                        raw_path="",
                        name="",
                        target_kind="include_router",
                        target_module=current_module,
                        target_symbol=router_var,
                        source_file=file_path,
                        line=node.lineno,
                    )
                )

    return routes, router_routes


def join_url_paths(prefix: str, segment: str) -> str:
    """
    Объединяет два сегмента URL-пути с единственным ведущим слэшем.

    Args:
        prefix (str): Накопленный родительский префикс URL.
        segment (str): Добавляемый сегмент пути дочернего маршрута.

    Returns:
        str: Нормализованный объединённый путь URL, начинающийся с `/`.
    """
    clean_prefix = prefix.strip("/")
    clean_segment = segment.lstrip("/")
    if clean_prefix and clean_segment:
        combined = f"{clean_prefix}/{clean_segment}"
    elif clean_prefix:
        combined = clean_prefix
    else:
        combined = clean_segment
    return f"/{combined}" if combined else "/"


def lookup_view(
    module: str,
    symbol: str,
    views_by_key: dict[tuple[str, str], ViewInfo],
) -> ViewInfo | None:
    """
    Находит `ViewInfo` по паре `(module, symbol)` с резервным поиском по суффиксу.

    Args:
        module (str): Путь к модулю целевого представления с точками.
        symbol (str): Имя класса или функции представления.
        views_by_key (dict[tuple[str, str], ViewInfo]): Индекс найденных представлений.

    Returns:
        ViewInfo | None: Найденный объект `ViewInfo` или `None`, если не найден.
    """
    if (module, symbol) in views_by_key:
        return views_by_key[(module, symbol)]
    for (mod, sym), info in views_by_key.items():
        if sym == symbol and (mod.endswith(f".{module}") or module.endswith(f".{mod}")):
            return info
    return None


def lookup_module_routes(
    module: str,
    routes_by_module: dict[str, list[RouteEntry]],
) -> str | None:
    """
    Находит ключ в `routes_by_module`, соответствующий подключаемому имени модуля.

    Args:
        module (str): Имя модуля, переданное в `include(...)`.
        routes_by_module (dict[str, list[RouteEntry]]): Словарь модулей URL и маршрутов.

    Returns:
        str | None: Подходящий ключ модуля из `routes_by_module` или `None`.
    """
    if module in routes_by_module:
        return module
    for key in routes_by_module:
        if key.endswith(f".{module}") or module.endswith(f".{key}"):
            return key
    return None


def is_viewset_view(
    view: ViewInfo,
    views_by_name: dict[str, list[ViewInfo]],
    visited: set[str] | None = None,
) -> tuple[bool, bool]:
    """
    Определяет по иерархии базовых классов, является ли view ViewSet и read-only.

    Args:
        view (ViewInfo): Метаданные проверяемого представления.
        views_by_name (dict[str, list[ViewInfo]]): Индекс представлений по имени класса.
        visited (set[str] | None): Множество уже просмотренных классов для защиты от циклов.

    Returns:
        tuple[bool, bool]: Пара флагов `(is_viewset, is_readonly)`.
    """
    visited = visited or set()
    if view.name in visited:
        return False, False
    visited.add(view.name)

    for base in view.bases:
        short = base.split(".")[-1]
        if "ReadOnlyModelViewSet" in short:
            return True, True
        if "ViewSet" in short:
            return True, False
        for candidate in views_by_name.get(short, []):
            is_vs, is_ro = is_viewset_view(candidate, views_by_name, visited)
            if is_vs:
                return True, is_ro
    return False, False


def derive_group_name(full_path: str, group_prefix: str) -> str:
    """
    Вычисляет единую метку группы эндпоинта из префикса `include` или URL-пути.

    Args:
        full_path (str): Полностью разрешённый URL-путь эндпоинта.
        group_prefix (str): Префикс верхнеуровневого `include(...)`, если задан.

    Returns:
        str: Нормализованная метка группы, начинающаяся с `/`.
    """
    if group_prefix:
        return f"/{group_prefix.strip('/')}"
    parts = [p for p in full_path.strip("/").split("/") if p]
    if not parts:
        return "/"
    if parts[0] == "api" and len(parts) >= 2:
        # Группируем верхнеуровневые /api/<resource> под /api, если они не через include()
        return "/api"
    return f"/{parts[0]}"


def expand_view_to_endpoints(
    full_path: str,
    group_name: str,
    route: RouteEntry,
    view: ViewInfo | None,
    views_by_name: dict[str, list[ViewInfo]],
    root_dir: Path,
) -> list[ResolvedEndpoint]:
    """
    Разворачивает сопоставленные маршрут и представление в список `ResolvedEndpoint`.

    Args:
        full_path (str): Полный URL-путь, собранный до текущего маршрута.
        group_name (str): Метка секции для группировки в Markdown-документе.
        route (RouteEntry): Описание маршрута, связывающего путь с представлением.
        view (ViewInfo | None): Метаданные представления или `None` для внешних целей.
        views_by_name (dict[str, list[ViewInfo]]): Индекс представлений по имени класса.
        root_dir (Path): Корневая директория для форматирования относительных путей.

    Returns:
        list[ResolvedEndpoint]: Список конкретных HTTP-эндпоинтов для маршрута.
    """
    if view is None:
        loc = (
            f"{route.source_file.relative_to(root_dir).as_posix()}:{route.line}"
            if route.source_file
            else ""
        )
        return [
            ResolvedEndpoint(
                group=group_name,
                http_method="*",
                full_path=full_path,
                url_name=route.name,
                view_label=f"{route.target_module}.{route.target_symbol}".strip("."),
                source_location=loc,
                permissions=[],
                comments=route.comments,
                class_docstring="",
                method_docstring="",
            )
        ]

    rel_loc = f"{view.file_path.relative_to(root_dir).as_posix()}:{view.line}"
    combined_comments = [*route.comments, *view.comments]
    endpoints: list[ResolvedEndpoint] = []

    if route.target_kind == "router_register":
        _, is_readonly = is_viewset_view(view, views_by_name)
        default_actions = READONLY_VIEWSET_METHODS if is_readonly else MODEL_VIEWSET_METHODS

        for action_name in default_actions:
            http_method, suffix = VIEWSET_ACTIONS[action_name]
            action_path = join_url_paths(full_path, suffix)
            if not action_path.endswith("/"):
                action_path += "/"
            method_doc = view.methods.get(action_name)
            endpoints.append(
                ResolvedEndpoint(
                    group=group_name,
                    http_method=http_method,
                    full_path=action_path,
                    url_name=f"{route.name}-{action_name.replace('_', '-')}" if route.name else "",
                    view_label=f"{view.name}.{action_name}",
                    source_location=rel_loc,
                    permissions=view.permissions,
                    comments=[*combined_comments, *(method_doc.comments if method_doc else [])],
                    class_docstring=view.docstring,
                    method_docstring=method_doc.docstring if method_doc else "",
                )
            )

        for method_name, method_doc in view.methods.items():
            if method_name in VIEWSET_ACTIONS:
                continue
            action_path = join_url_paths(full_path, method_doc.detail_suffix)
            for http_method in method_doc.http_methods:
                endpoints.append(
                    ResolvedEndpoint(
                        group=group_name,
                        http_method=http_method,
                        full_path=action_path,
                        url_name=f"{route.name}-{method_name.replace('_', '-')}" if route.name else "",
                        view_label=f"{view.name}.{method_name}",
                        source_location=f"{view.file_path.relative_to(root_dir).as_posix()}:{method_doc.line}",
                        permissions=view.permissions,
                        comments=[*combined_comments, *method_doc.comments],
                        class_docstring=view.docstring,
                        method_docstring=method_doc.docstring,
                    )
                )
        return endpoints

    if view.methods:
        for method_name, method_doc in view.methods.items():
            for http_method in method_doc.http_methods:
                view_label = view.name if view.kind == "function" else f"{view.name}.{method_name}"
                endpoints.append(
                    ResolvedEndpoint(
                        group=group_name,
                        http_method=http_method,
                        full_path=full_path,
                        url_name=route.name,
                        view_label=view_label,
                        source_location=f"{view.file_path.relative_to(root_dir).as_posix()}:{method_doc.line}",
                        permissions=view.permissions,
                        comments=[*combined_comments, *method_doc.comments],
                        class_docstring=view.docstring if view.kind == "class" else "",
                        method_docstring=method_doc.docstring,
                    )
                )
    else:
        endpoints.append(
            ResolvedEndpoint(
                group=group_name,
                http_method="*",
                full_path=full_path,
                url_name=route.name,
                view_label=view.name,
                source_location=rel_loc,
                permissions=view.permissions,
                comments=combined_comments,
                class_docstring=view.docstring,
                method_docstring="",
            )
        )
    return endpoints


def resolve_all_endpoints(
    root_dir: Path,
) -> tuple[list[ResolvedEndpoint], list[ViewInfo]]:
    """
    Сканирует `root_dir`, парсит представления и URL-маршруты и разрешает эндпоинты.

    Args:
        root_dir (Path): Корневая директория Django-проекта для анализа.

    Returns:
        tuple[list[ResolvedEndpoint], list[ViewInfo]]: Список разрешённых эндпоинтов
            и представления, не привязанные ни к одному найденному маршруту.
    """
    py_files = collect_python_files(root_dir)
    views_by_key: dict[tuple[str, str], ViewInfo] = {}
    views_by_name: dict[str, list[ViewInfo]] = {}
    all_views: list[ViewInfo] = []
    routes_by_module: dict[str, list[RouteEntry]] = {}
    router_routes_by_module: dict[str, dict[str, list[RouteEntry]]] = {}

    for file_path in py_files:
        source = file_path.read_text(encoding="utf-8")
        try:
            tree = ast.parse(source, filename=str(file_path))
        except SyntaxError:
            continue

        comments_by_line = extract_comments_by_line(source)
        mod_candidates = module_names_for_file(file_path, root_dir)
        primary_mod = mod_candidates[0] if mod_candidates else file_path.stem

        parsed_views = parse_views_in_file(file_path, tree, comments_by_line, primary_mod)
        for view in parsed_views:
            all_views.append(view)
            views_by_name.setdefault(view.name, []).append(view)
            for mod in mod_candidates:
                views_by_key[(mod, view.name)] = view

        routes, router_routes = parse_urls_in_file(file_path, tree, comments_by_line, primary_mod)
        if routes or router_routes:
            for mod in mod_candidates:
                if routes:
                    routes_by_module[mod] = routes
                if router_routes:
                    router_routes_by_module[mod] = router_routes

    included_files: set[Path] = set()
    for routes in routes_by_module.values():
        for route in routes:
            if route.target_kind == "include_module":
                resolved_mod = lookup_module_routes(route.target_module, routes_by_module)
                if resolved_mod:
                    child_routes = routes_by_module.get(resolved_mod, [])
                    if child_routes and child_routes[0].source_file is not None:
                        included_files.add(child_routes[0].source_file)

    # Убираем дубликаты модулей, зарегистрированных как `<app>.urls` и `src.<app>.urls`
    seen_files: set[Path] = set()
    root_modules: list[str] = []
    for mod, routes in routes_by_module.items():
        source_file = routes[0].source_file if routes else None
        if source_file and (source_file in included_files or source_file in seen_files):
            continue
        if source_file:
            seen_files.add(source_file)
        root_modules.append(mod)

    resolved_endpoints: list[ResolvedEndpoint] = []
    used_view_ids: set[int] = set()

    def walk_routes(mod: str, prefix: str, group_prefix: str, visited_mods: set[str]) -> None:
        """
        Рекурсивно обходит подключённые URL-модули и собирает разрешённые эндпоинты.

        Args:
            mod (str): Текущий ключ URL-модуля для обхода.
            prefix (str): Накопленный префикс URL-пути от родительских `include`.
            group_prefix (str): Верхнеуровневый префикс `include` для метки группы.
            visited_mods (set[str]): Уже посещённые в этой ветке модули во избежание
                бесконечной рекурсии.
        """
        if mod in visited_mods:
            return
        visited_mods.add(mod)
        for route in routes_by_module.get(mod, []):
            next_prefix = join_url_paths(prefix, route.raw_path)
            if route.target_kind == "include_module":
                child_mod = lookup_module_routes(route.target_module, routes_by_module)
                if child_mod:
                    next_group = group_prefix or next_prefix
                    walk_routes(child_mod, next_prefix, next_group, visited_mods.copy())
            elif route.target_kind == "include_router":
                router_map = router_routes_by_module.get(route.target_module, {})
                for reg_entry in router_map.get(route.target_symbol, []):
                    reg_path = join_url_paths(next_prefix, reg_entry.raw_path)
                    if not reg_path.endswith("/"):
                        reg_path += "/"
                    group_name = derive_group_name(reg_path, group_prefix)
                    view = lookup_view(reg_entry.target_module, reg_entry.target_symbol, views_by_key)
                    if view is not None:
                        used_view_ids.add(id(view))
                    resolved_endpoints.extend(
                        expand_view_to_endpoints(
                            reg_path, group_name, reg_entry, view, views_by_name, root_dir
                        )
                    )
            else:
                group_name = derive_group_name(next_prefix, group_prefix)
                view = lookup_view(route.target_module, route.target_symbol, views_by_key)
                if view is not None:
                    used_view_ids.add(id(view))
                resolved_endpoints.extend(
                    expand_view_to_endpoints(
                        next_prefix, group_name, route, view, views_by_name, root_dir
                    )
                )

    for root_mod in root_modules:
        walk_routes(root_mod, "", "", set())

    unrouted_views = [
        view
        for view in all_views
        if id(view) not in used_view_ids
        and (view.methods or any("View" in b for b in view.bases))
    ]
    return resolved_endpoints, unrouted_views


def group_endpoints(endpoints: list[ResolvedEndpoint]) -> dict[str, list[ResolvedEndpoint]]:
    """
    Группирует эндпоинты по метке `group` с сохранением порядка обнаружения.

    Args:
        endpoints (list[ResolvedEndpoint]): Плоский список разрешённых эндпоинтов.

    Returns:
        dict[str, list[ResolvedEndpoint]]: Упорядоченный словарь `группа -> эндпоинты`.
    """
    grouped: dict[str, list[ResolvedEndpoint]] = {}
    for ep in endpoints:
        grouped.setdefault(ep.group, []).append(ep)
    return grouped


def format_markdown(
    endpoints: list[ResolvedEndpoint],
    unrouted_views: list[ViewInfo],
    root_dir: Path,
    title: str,
) -> str:
    """
    Форматирует разрешённые эндпоинты и непривязанные views в Markdown-документ.

    Args:
        endpoints (list[ResolvedEndpoint]): Разрешённые API-эндпоинты для вывода.
        unrouted_views (list[ViewInfo]): Представления без привязки к URL-маршруту.
        root_dir (Path): Просканированная корневая директория для заголовка и путей.
        title (str): Главный заголовок формируемого Markdown-документа.

    Returns:
        str: Сформированный Markdown-документ с завершающим переносом строки.
    """
    grouped = group_endpoints(endpoints)
    lines: list[str] = [
        f"# {title}",
        "",
        f"- **Scanned directory:** `{root_dir.as_posix()}`",
        f"- **Total groups:** {len(grouped)}",
        f"- **Total endpoints:** {len(endpoints)}",
        "",
    ]

    if grouped:
        lines.extend(["## Summary", ""])
        for group_name, group_items in grouped.items():
            lines.extend(
                [
                    f"### `{group_name}` ({len(group_items)})",
                    "",
                    "| Method | Path | Name | View | Source |",
                    "| --- | --- | --- | --- | --- |",
                ]
            )
            for ep in group_items:
                name_cell = f"`{ep.url_name}`" if ep.url_name else "—"
                view_cell = f"`{ep.view_label}`" if ep.view_label else "—"
                src_cell = f"`{ep.source_location}`" if ep.source_location else "—"
                lines.append(
                    f"| `{ep.http_method}` | `{ep.full_path}` | {name_cell} | {view_cell} | {src_cell} |"
                )
            lines.append("")

        lines.extend(["## Endpoint Details", ""])
        for group_name, group_items in grouped.items():
            lines.extend([f"### `{group_name}`", ""])
            for ep in group_items:
                lines.append(f"#### `{ep.http_method} {ep.full_path}`")
                lines.append("")
                if ep.url_name:
                    lines.append(f"- **URL Name:** `{ep.url_name}`")
                if ep.view_label:
                    lines.append(f"- **View:** `{ep.view_label}`")
                if ep.source_location:
                    lines.append(f"- **Source:** `{ep.source_location}`")
                if ep.permissions:
                    perms = ", ".join(f"`{p}`" for p in ep.permissions)
                    lines.append(f"- **Permissions:** {perms}")
                lines.append("")

                if ep.comments:
                    lines.append("**Comments:**")
                    lines.append("")
                    for comment in ep.comments:
                        lines.append(f"> {comment}")
                    lines.append("")

                if ep.class_docstring:
                    lines.append("**View Description:**")
                    lines.append("")
                    lines.append(ep.class_docstring)
                    lines.append("")

                if ep.method_docstring:
                    lines.append("**Method Docstring:**")
                    lines.append("")
                    lines.append(ep.method_docstring)
                    lines.append("")

                lines.append("---")
                lines.append("")
    else:
        lines.extend(["No URL endpoints were found in the scanned directory.", ""])

    if unrouted_views:
        lines.extend(["## Unrouted Views", ""])
        for view in unrouted_views:
            rel_loc = f"{view.file_path.relative_to(root_dir).as_posix()}:{view.line}"
            lines.append(f"### `{view.name}` (`{rel_loc}`)")
            lines.append("")
            for comment in view.comments:
                lines.append(f"> {comment}")
            if view.comments:
                lines.append("")
            if view.docstring:
                lines.append(view.docstring)
                lines.append("")
            for method_doc in view.methods.values():
                methods_str = ", ".join(method_doc.http_methods)
                lines.append(f"- **`{methods_str}` `{method_doc.name}`** (line {method_doc.line})")
                for comment in method_doc.comments:
                    lines.append(f"  > {comment}")
                if method_doc.docstring:
                    indented = "\n".join(f"  {line}" for line in method_doc.docstring.splitlines())
                    lines.append(indented)
            lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """
    Разбирает аргументы командной строки для скрипта экспорта эндпоинтов.

    Args:
        argv (list[str] | None): Явный список аргументов CLI или `None` для `sys.argv`.

    Returns:
        argparse.Namespace: Разобранные аргументы с полями `input_dir`,
            `output_file` и `title`.
    """
    parser = argparse.ArgumentParser(
        description="Export Django/DRF endpoints with comments and docstrings to a Markdown file."
    )
    parser.add_argument(
        "input_dir",
        type=Path,
        help="Path to the directory to search for .py files and endpoints.",
    )
    parser.add_argument(
        "output_file",
        type=Path,
        help="Path to the output .md file.",
    )
    parser.add_argument(
        "--title",
        default="API Endpoints Reference",
        help="Document title for the generated Markdown file.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """
    Запускает CLI экспорта эндпоинтов и записывает результат в Markdown-файл.

    Args:
        argv (list[str] | None): Явный список аргументов CLI или `None` для `sys.argv`.

    Raises:
        SystemExit: Если `input_dir` не существует или не является директорией.

    Returns:
        int: Код завершения процесса (`0` при успехе).
    """
    args = parse_args(argv)
    input_dir = args.input_dir.resolve()
    output_file = args.output_file.resolve()

    if not input_dir.exists() or not input_dir.is_dir():
        raise SystemExit(f"Input directory does not exist or is not a directory: {input_dir}")

    endpoints, unrouted_views = resolve_all_endpoints(input_dir)
    markdown = format_markdown(endpoints, unrouted_views, input_dir, args.title)

    output_file.parent.mkdir(parents=True, exist_ok=True)
    output_file.write_text(markdown, encoding="utf-8")
    print(f"Exported {len(endpoints)} endpoints to {output_file}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
