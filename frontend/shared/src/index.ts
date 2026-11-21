export { API_BASE_URL, apiClient } from "./shared/api/axios";
export {
  useClassrooms,
  useDictionaries,
  useLanguages,
  useLevels,
  useStudyFormats,
} from "./shared/hooks/useDictionaries";
export { cn } from "./shared/lib/utils";
export { Button, buttonVariants, type ButtonProps } from "./shared/ui/button";
export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogProps,
} from "./shared/ui/dialog";
export { Input, type InputProps } from "./shared/ui/input";
export {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./shared/ui/table";

export * from "./entities/application/api";
export * from "./entities/application/types";
export * from "./entities/certificate/api";
export * from "./entities/certificate/types";
export * from "./entities/dictionaries/api";
export * from "./entities/dictionaries/types";
export * from "./entities/group/api";
export * from "./entities/group/types";
export * from "./entities/lesson/api";
export * from "./entities/lesson/types";
export * from "./entities/user/api";
export * from "./entities/user/types";

export { ApplicationSubmitForm } from "./features/application-submit/ApplicationSubmitForm";
export { LoginForm, type LoginFormProps } from "./features/auth/LoginForm";
export { useAuth, type LoginCredentials } from "./features/auth/useAuth";
export {
  CertificateDownloadButton,
  type CertificateDownloadButtonProps,
} from "./features/certificate-download/CertificateDownloadButton";
export {
  JournalGradingTable,
  type JournalGradingTableProps,
} from "./features/journal-grading/JournalGradingTable";
