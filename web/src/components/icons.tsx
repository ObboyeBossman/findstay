import type { FC, SVGAttributes } from 'react';
import {
  ArrowCounterClockwise as PhosphorArrowCounterClockwise,
  ArrowClockwise as PhosphorArrowClockwise,
  ArrowLeft as PhosphorArrowLeft,
  ArrowRight as PhosphorArrowRight,
  ArrowSquareOut as PhosphorArrowSquareOut,
  ArrowUp as PhosphorArrowUp,
  At as PhosphorAt,
  Bed as PhosphorBed,
  Bell as PhosphorBell,
  Buildings as PhosphorBuildings,
  CalendarBlank as PhosphorCalendarBlank,
  CalendarCheck as PhosphorCalendarCheck,
  CalendarDots as PhosphorCalendarDots,
  Camera as PhosphorCamera,
  Car as PhosphorCar,
  CaretDown as PhosphorCaretDown,
  CaretLeft as PhosphorCaretLeft,
  CaretRight as PhosphorCaretRight,
  ChatCircle as PhosphorChatCircle,
  Check as PhosphorCheck,
  CheckCircle as PhosphorCheckCircle,
  Checks as PhosphorChecks,
  Circle as PhosphorCircle,
  CircleNotch as PhosphorCircleNotch,
  ClipboardText as PhosphorClipboardText,
  Clock as PhosphorClock,
  CloudArrowUp as PhosphorCloudArrowUp,
  Compass as PhosphorCompass,
  Copy as PhosphorCopy,
  DeviceMobile as PhosphorDeviceMobile,
  Drop as PhosphorDrop,
  Envelope as PhosphorEnvelope,
  EnvelopeOpen as PhosphorEnvelopeOpen,
  EnvelopeSimple as PhosphorEnvelopeSimple,
  Eye as PhosphorEye,
  EyeSlash as PhosphorEyeSlash,
  FileMagnifyingGlass as PhosphorFileMagnifyingGlass,
  FileText as PhosphorFileText,
  Flag as PhosphorFlag,
  FloppyDisk as PhosphorFloppyDisk,
  ForkKnife as PhosphorForkKnife,
  Funnel as PhosphorFunnel,
  GearSix as PhosphorGearSix,
  Gift as PhosphorGift,
  Globe as PhosphorGlobe,
  GoogleLogo as PhosphorGoogleLogo,
  Heart as PhosphorHeart,
  House as PhosphorHouse,
  HouseLine as PhosphorHouseLine,
  Image as PhosphorImage,
  Info as PhosphorInfo,
  Key as PhosphorKey,
  Lightning as PhosphorLightning,
  List as PhosphorList,
  Lock as PhosphorLock,
  LockKey as PhosphorLockKey,
  MagnifyingGlass as PhosphorMagnifyingGlass,
  MapPin as PhosphorMapPin,
  Money as PhosphorMoney,
  NotePencil as PhosphorNotePencil,
  PaperPlaneTilt as PhosphorPaperPlaneTilt,
  PauseCircle as PhosphorPauseCircle,
  PencilLine as PhosphorPencilLine,
  PencilSimple as PhosphorPencilSimple,
  Phone as PhosphorPhone,
  PlayCircle as PhosphorPlayCircle,
  Plus as PhosphorPlus,
  Prohibit as PhosphorProhibit,
  Question as PhosphorQuestion,
  SealCheck as PhosphorSealCheck,
  ShareNetwork as PhosphorShareNetwork,
  Shield as PhosphorShield,
  ShieldCheck as PhosphorShieldCheck,
  ShieldSlash as PhosphorShieldSlash,
  ShieldWarning as PhosphorShieldWarning,
  SignIn as PhosphorSignIn,
  SignOut as PhosphorSignOut,
  SlidersHorizontal as PhosphorSlidersHorizontal,
  Sparkle as PhosphorSparkle,
  Spinner as PhosphorSpinner,
  SquaresFour as PhosphorSquaresFour,
  Star as PhosphorStar,
  Suitcase as PhosphorSuitcase,
  Television as PhosphorTelevision,
  Trash as PhosphorTrash,
  Tray as PhosphorTray,
  UploadSimple as PhosphorUploadSimple,
  User as PhosphorUser,
  UserCheck as PhosphorUserCheck,
  UserCircle as PhosphorUserCircle,
  UserPlus as PhosphorUserPlus,
  Users as PhosphorUsers,
  UsersThree as PhosphorUsersThree,
  Warning as PhosphorWarning,
  WarningCircle as PhosphorWarningCircle,
  Waves as PhosphorWaves,
  WifiHigh as PhosphorWifiHigh,
  Wind as PhosphorWind,
  X as PhosphorX,
  XCircle as PhosphorXCircle,
  type Icon,
  type IconProps,
  type IconWeight,
} from '@phosphor-icons/react';

type AppIconProps = Omit<SVGAttributes<SVGSVGElement>, 'color'> &
  Omit<IconProps, 'size'> & { size?: number; strokeWidth?: number };

export type LucideIcon = FC<AppIconProps>;

function withPhosphorWeight(Component: Icon): LucideIcon {
  return function FindStayIcon({ strokeWidth, weight, className, ...props }: AppIconProps) {
    const hasFillClass = typeof className === 'string' && /\bfill-/.test(className);
    const iconWeight: IconWeight =
      weight ?? (hasFillClass || (strokeWidth !== undefined && strokeWidth >= 2.3) ? 'fill' : 'bold');
    return <Component {...props} className={className} weight={iconWeight} />;
  };
}

export const AlertCircle = withPhosphorWeight(PhosphorWarningCircle);
export const AlertTriangle = withPhosphorWeight(PhosphorWarning);
export const ArrowLeft = withPhosphorWeight(PhosphorArrowLeft);
export const ArrowRight = withPhosphorWeight(PhosphorArrowRight);
export const ArrowUp = withPhosphorWeight(PhosphorArrowUp);
export const At = withPhosphorWeight(PhosphorAt);
export const BadgeCheck = withPhosphorWeight(PhosphorSealCheck);
export const Ban = withPhosphorWeight(PhosphorProhibit);
export const Banknote = withPhosphorWeight(PhosphorMoney);
export const BedDouble = withPhosphorWeight(PhosphorBed);
export const Bell = withPhosphorWeight(PhosphorBell);
export const Building2 = withPhosphorWeight(PhosphorBuildings);
export const Calendar = withPhosphorWeight(PhosphorCalendarBlank);
export const CalendarCheck2 = withPhosphorWeight(PhosphorCalendarCheck);
export const CalendarDays = withPhosphorWeight(PhosphorCalendarDots);
export const Camera = withPhosphorWeight(PhosphorCamera);
export const Car = withPhosphorWeight(PhosphorCar);
export const Check = withPhosphorWeight(PhosphorCheck);
export const CheckCheck = withPhosphorWeight(PhosphorChecks);
export const CheckCircle2 = withPhosphorWeight(PhosphorCheckCircle);
export const ChevronDown = withPhosphorWeight(PhosphorCaretDown);
export const ChevronLeft = withPhosphorWeight(PhosphorCaretLeft);
export const ChevronRight = withPhosphorWeight(PhosphorCaretRight);
export const Circle = withPhosphorWeight(PhosphorCircle);
export const ClipboardCheck = withPhosphorWeight(PhosphorClipboardText);
export const Clock = withPhosphorWeight(PhosphorClock);
export const Compass = withPhosphorWeight(PhosphorCompass);
export const Copy = withPhosphorWeight(PhosphorCopy);
export const DeviceMobile = withPhosphorWeight(PhosphorDeviceMobile);
export const Droplets = withPhosphorWeight(PhosphorDrop);
export const Edit3 = withPhosphorWeight(PhosphorPencilSimple);
export const ExternalLink = withPhosphorWeight(PhosphorArrowSquareOut);
export const Eye = withPhosphorWeight(PhosphorEye);
export const EyeOff = withPhosphorWeight(PhosphorEyeSlash);
export const FileCheck2 = withPhosphorWeight(PhosphorFileText);
export const FileEdit = withPhosphorWeight(PhosphorNotePencil);
export const FileSearch = withPhosphorWeight(PhosphorFileMagnifyingGlass);
export const FileText = withPhosphorWeight(PhosphorFileText);
export const Filter = withPhosphorWeight(PhosphorFunnel);
export const Flag = withPhosphorWeight(PhosphorFlag);
export const Gift = withPhosphorWeight(PhosphorGift);
export const Globe = withPhosphorWeight(PhosphorGlobe);
export const GoogleLogo = withPhosphorWeight(PhosphorGoogleLogo);
export const Heart = withPhosphorWeight(PhosphorHeart);
export const HelpCircle = withPhosphorWeight(PhosphorQuestion);
export const Home = withPhosphorWeight(PhosphorHouse);
export const HouseLine = withPhosphorWeight(PhosphorHouseLine);
export const ImagePlus = withPhosphorWeight(PhosphorImage);
export const Inbox = withPhosphorWeight(PhosphorTray);
export const Info = withPhosphorWeight(PhosphorInfo);
export const KeyRound = withPhosphorWeight(PhosphorKey);
export const LayoutDashboard = withPhosphorWeight(PhosphorSquaresFour);
export const LayoutGrid = withPhosphorWeight(PhosphorSquaresFour);
export const Loader = withPhosphorWeight(PhosphorSpinner);
export const Loader2 = withPhosphorWeight(PhosphorCircleNotch);
export const Lock = withPhosphorWeight(PhosphorLock);
export const LockKey = withPhosphorWeight(PhosphorLockKey);
export const LogIn = withPhosphorWeight(PhosphorSignIn);
export const LogOut = withPhosphorWeight(PhosphorSignOut);
export const Mail = withPhosphorWeight(PhosphorEnvelope);
export const MailCheck = withPhosphorWeight(PhosphorEnvelopeOpen);
export const MailPlus = withPhosphorWeight(PhosphorEnvelopeSimple);
export const MapPin = withPhosphorWeight(PhosphorMapPin);
export const Menu = withPhosphorWeight(PhosphorList);
export const MessageCircle = withPhosphorWeight(PhosphorChatCircle);

/** Minimal two-line asymmetric menu icon styled on Phosphor's 256px bold grid. */
export const MenuTwoLine: LucideIcon = ({ className, ...props }) => (
  <svg
    viewBox="0 0 256 256"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    {...props}
  >
    <line
      x1="44"
      y1="100"
      x2="212"
      y2="100"
      stroke="currentColor"
      strokeWidth="22"
      strokeLinecap="round"
    />
    <line
      x1="44"
      y1="156"
      x2="152"
      y2="156"
      stroke="currentColor"
      strokeWidth="22"
      strokeLinecap="round"
    />
  </svg>
);
export const PauseCircle = withPhosphorWeight(PhosphorPauseCircle);

/** Minimal right-hand side-panel toggle icon styled like the prototype toolbar. */
export const PanelRight: LucideIcon = ({ className, weight, ...props }) => (
  <svg
    viewBox="0 0 256 256"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    {...props}
  >
    {weight === 'duotone' ? (
      <path
        d="M158 44H182C202.987 44 220 61.0132 220 82V174C220 194.987 202.987 212 182 212H158V44Z"
        fill="currentColor"
        fillOpacity="0.16"
      />
    ) : null}
    <rect
      x="36"
      y="44"
      width="184"
      height="168"
      rx="38"
      stroke="currentColor"
      strokeWidth="18"
    />
    <line
      x1="158"
      y1="44"
      x2="158"
      y2="212"
      stroke="currentColor"
      strokeWidth="18"
    />
  </svg>
);
export const PencilLine = withPhosphorWeight(PhosphorPencilLine);
export const Phone = withPhosphorWeight(PhosphorPhone);
export const PlayCircle = withPhosphorWeight(PhosphorPlayCircle);
export const Plus = withPhosphorWeight(PhosphorPlus);
export const RefreshCw = withPhosphorWeight(PhosphorArrowClockwise);
export const RotateCcw = withPhosphorWeight(PhosphorArrowCounterClockwise);
export const Save = withPhosphorWeight(PhosphorFloppyDisk);
export const Search = withPhosphorWeight(PhosphorMagnifyingGlass);
export const Send = withPhosphorWeight(PhosphorPaperPlaneTilt);
export const Settings = withPhosphorWeight(PhosphorGearSix);
export const Share2 = withPhosphorWeight(PhosphorShareNetwork);
export const Shield = withPhosphorWeight(PhosphorShield);
export const ShieldAlert = withPhosphorWeight(PhosphorShieldWarning);
export const ShieldBan = withPhosphorWeight(PhosphorShieldSlash);
export const ShieldCheck = withPhosphorWeight(PhosphorShieldCheck);
export const Sliders = withPhosphorWeight(PhosphorSlidersHorizontal);
export const Sparkles = withPhosphorWeight(PhosphorSparkle);
export const Star = withPhosphorWeight(PhosphorStar);
export const Suitcase = withPhosphorWeight(PhosphorSuitcase);
export const Trash2 = withPhosphorWeight(PhosphorTrash);
export const Tv = withPhosphorWeight(PhosphorTelevision);
export const Upload = withPhosphorWeight(PhosphorUploadSimple);
export const UploadCloud = withPhosphorWeight(PhosphorCloudArrowUp);
export const User = withPhosphorWeight(PhosphorUser);
export const UserCheck = withPhosphorWeight(PhosphorUserCheck);
export const UserCircle = withPhosphorWeight(PhosphorUserCircle);
export const UserPlus = withPhosphorWeight(PhosphorUserPlus);
export const Users = withPhosphorWeight(PhosphorUsers);
export const UsersThree = withPhosphorWeight(PhosphorUsersThree);
export const Utensils = withPhosphorWeight(PhosphorForkKnife);
export const Waves = withPhosphorWeight(PhosphorWaves);
export const Wifi = withPhosphorWeight(PhosphorWifiHigh);
export const Wind = withPhosphorWeight(PhosphorWind);
export const X = withPhosphorWeight(PhosphorX);
export const XCircle = withPhosphorWeight(PhosphorXCircle);
export const Zap = withPhosphorWeight(PhosphorLightning);
