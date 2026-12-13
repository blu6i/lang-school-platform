export {
  API_BASE_URL,
  apiClient,
  configureAuthClient,
  getActivePortal,
  tokenStorage,
  type PortalScope,
  type StoredTokens,
} from "./shared/api/axios";
export { figmaIcons } from "./shared/assets/icons";
export {
  useAgeCategories,
  useClassroomEquipment,
  useClassrooms,
  useContactTypes,
  useDictionaries,
  useLanguages,
  useLevels,
  useRelationTypes,
  useSchoolInfo,
  useStudyFormats,
} from "./shared/hooks/useDictionaries";
export { extractApiError } from "./shared/lib/apiError";
export { cn } from "./shared/lib/utils";
export {
  extractPhoneDigits,
  formatPhoneDisplay,
  formatPhoneMask,
  normalizePhone,
} from "./shared/lib/phone";
export {
  formatIsoCalendarDateRu,
  formatIsoDateRu,
  formatIsoDateTimeRu,
  formatTimeRange,
  type FormatTimeRangeOptions,
  padTwo,
  parseRuDateToIso,
  toIsoDateLocal,
} from "./shared/lib/date";
export { useDebouncedValue } from "./shared/lib/useDebouncedValue";
export { formatAgeRu, formatLessonsCount } from "./shared/lib/plural";
export { formatLessonTitle } from "./shared/lib/lesson";
export {
  ActivityCalendar,
  ActivityDayCell,
  type ActivityCalendarDay,
  type ActivityCalendarProps,
  type ActivityDayCellProps,
  type ActivityLevel,
} from "./shared/ui/activity-calendar";
export {
  ArchiveButton,
  type ArchiveButtonProps,
} from "./shared/ui/archive-button";
export {
  AvailabilityMatrix,
  type AvailabilityCellKind,
  type AvailabilityLegendItem,
  type AvailabilityMatrixCell,
  type AvailabilityMatrixProps,
  type AvailabilityMatrixRow,
} from "./shared/ui/availability-matrix";
export {
  BackBreadcrumb,
  type BackBreadcrumbProps,
} from "./shared/ui/back-breadcrumb";
export {
  Button,
  buttonVariants,
  CollapseToggleButton,
  IconButton,
  iconButtonVariants,
  type ButtonProps,
  type CollapseToggleButtonProps,
  type IconButtonProps,
} from "./shared/ui/button";
export {
  CalendarDatePicker,
  CalendarDay,
  DatePreset,
  getMonthGridDates,
  isSameCalendarDay,
  RUSSIAN_MONTHS,
  RUSSIAN_WEEKDAYS_SHORT,
  type CalendarDatePickerProps,
  type CalendarDayProps,
  type CalendarDayState,
  type DatePresetProps,
} from "./shared/ui/calendar";
export { Checkbox, type CheckboxProps } from "./shared/ui/checkbox";
export {
  ConfirmDialog,
  type ConfirmDialogProps,
} from "./shared/ui/confirm-dialog";
export {
  ContactInfo,
  type ContactInfoProps,
} from "./shared/ui/contact-info";
export {
  DataTable,
  type DataTableColumn,
  type DataTableFilterTab,
  type DataTableProps,
} from "./shared/ui/data-table";
export {
  CurrentWeekButton,
  DateRangePicker,
  DEFAULT_DATE_PRESETS,
  formatRuDate,
  getCurrentWeekDateRange,
  type CurrentWeekButtonProps,
  type DateRangePresetOption,
  type DateRangePickerProps,
  type DateRangeValue,
} from "./shared/ui/date-range-picker";
export {
  DaySchedule,
  ScheduleSlotCell,
  type DayScheduleProps,
  type DayScheduleRow,
  type ScheduleSlotCellProps,
  type ScheduleSlotStatus,
} from "./shared/ui/day-schedule";
export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogProps,
} from "./shared/ui/dialog";
export {
  AddEntityItemButton,
  CopyEntityButton,
  EditEntityButton,
  EntityActionButton,
  type EntityActionButtonProps,
} from "./shared/ui/entity-action-buttons";
export {
  EquipmentPickerModal,
  type EquipmentPickerModalProps,
} from "./shared/ui/equipment-picker-modal";
export { FilterChip, type FilterChipProps } from "./shared/ui/filter-chip";
export {
  AnchoredDropdown,
  FilterSelectDropdown,
  MultiSelectFilterField,
  RowActionsMenu,
  RowActionsTrigger,
  TableFilterMenu,
  type AnchoredDropdownProps,
  type FilterSelectDropdownProps,
  type FilterSelectOption,
  type MultiSelectFilterFieldProps,
  type RowActionItem,
  type RowActionsMenuProps,
  type RowActionsTriggerProps,
  type TableFilterMenuProps,
} from "./shared/ui/filter-menus";
export {
  Input,
  InputHeader,
  InputSupportingText,
  type InputFieldType,
  type InputHeaderProps,
  type InputProps,
  type InputSupportingTextProps,
  type SelectOption,
} from "./shared/ui/input";
export {
  InDevelopmentStub,
  type InDevelopmentStubProps,
} from "./shared/ui/in-development-stub";
export {
  PersonShortName,
  type PersonShortNameProps,
} from "./shared/ui/person-short-name";
export { PropertyItem, type PropertyItemProps } from "./shared/ui/property-item";
export {
  ScheduleHeatmapCalendar,
  type ScheduleHeatmapCalendarProps,
} from "./shared/ui/schedule-heatmap-calendar";
export {
  OccupancyMatrixGrid,
  type OccupancyBellSlot,
  type OccupancyGridRow,
  type OccupancyMatrixGridProps,
} from "./shared/ui/occupancy-matrix-grid";
export {
  DayToggle,
  SlotBuilder,
  TimeChip,
  type DayToggleProps,
  type DayToggleState,
  type SlotBuilderDayRow,
  type SlotBuilderProps,
  type TimeChipProps,
  type TimeChipState,
} from "./shared/ui/slot-builder";
export {
  StatusBadge,
  type StatusBadgeProps,
  type StatusBadgeStatus,
} from "./shared/ui/status-badge";
export {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./shared/ui/table";
export {
  TagListCell,
  type TagListCellItem,
  type TagListCellProps,
} from "./shared/ui/tag-list-cell";
export { Textarea, type TextareaProps } from "./shared/ui/textarea";
export {
  Tooltip,
  type TooltipPlacement,
  type TooltipProps,
} from "./shared/ui/tooltip";
export {
  ToastProvider,
  useToast,
  type ToastItem,
  type ToastVariant,
} from "./shared/ui/toast";

export * from "./entities/application/api";
export * from "./entities/application/types";
export * from "./entities/certificate/api";
export * from "./entities/certificate/types";
export * from "./entities/dashboard/api";
export * from "./entities/dashboard/types";
export * from "./entities/dictionaries/api";
export * from "./entities/dictionaries/types";
export * from "./entities/group/api";
export * from "./entities/group/types";
export {
  AttendanceStatusBadge,
  type AttendanceStatusBadgeProps,
} from "./entities/group/ui/AttendanceStatusBadge";
export * from "./entities/lesson/api";
export * from "./entities/lesson/types";
export * from "./entities/study-plan/api";
export * from "./entities/study-plan/types";
export * from "./entities/teacher/api";
export * from "./entities/teacher/types";
export * from "./entities/user/api";
export * from "./entities/user/staffApi";
export * from "./entities/user/staffTypes";
export * from "./entities/user/types";
export {
  AccountStatusBadge,
  type AccountStatusBadgeProps,
} from "./entities/user/ui/AccountStatusBadge";
export {
  RoleBadge,
  type RoleBadgeProps,
} from "./entities/user/ui/RoleBadge";
export {
  formatUserFullName,
  formatUserShortName,
  resolveUserFullName,
  type FullNameSource,
} from "./entities/user/lib/formatUserName";
export {
  type ClientLifecycleBadge,
  formatUserRole,
  getClientLifecycleBadge,
  USER_ROLE_LABELS,
} from "./entities/user/lib/labels";
export {
  UserWelcomeCard,
  type UserWelcomeCardProps,
} from "./entities/user/ui/UserWelcomeCard";

export { ApplicationSubmitForm } from "./features/application-submit/ApplicationSubmitForm";
export {
  AuthLoadingScreen,
  type AuthLoadingScreenProps,
} from "./features/auth/AuthLoadingScreen";
export {
  AccountActivateFlow,
  type AccountActivateFlowProps,
} from "./features/auth/AccountActivateFlow";
export { AuthFlow, type AuthFlowProps } from "./features/auth/AuthFlow";
export { AuthErrorScreen, type AuthErrorScreenProps } from "./features/auth/AuthErrorScreen";
export { LoginForm, type LoginFormProps } from "./features/auth/LoginForm";
export {
  LogoutButton,
  type LogoutButtonProps,
} from "./features/auth/LogoutButton";
export { useAuth, type LoginCredentials, type RestoreAccountPayload } from "./features/auth/useAuth";
export {
  CertificateDownloadButton,
  type CertificateDownloadButtonProps,
} from "./features/certificate-download/CertificateDownloadButton";
export {
  JournalGradingTable,
  type JournalGradingTableProps,
} from "./features/journal-grading/JournalGradingTable";
