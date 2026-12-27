import type { FC, SVGAttributes } from 'react';
import type { Icon, IconProps, IconWeight } from '@phosphor-icons/react';
import { ArrowCounterClockwise as PhosphorArrowCounterClockwise } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise';
import { ArrowClockwise as PhosphorArrowClockwise } from '@phosphor-icons/react/dist/csr/ArrowClockwise';
import { ArrowLeft as PhosphorArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ArrowRight as PhosphorArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { ArrowSquareOut as PhosphorArrowSquareOut } from '@phosphor-icons/react/dist/csr/ArrowSquareOut';
import { ArrowUp as PhosphorArrowUp } from '@phosphor-icons/react/dist/csr/ArrowUp';
import { ArrowsOutSimple as PhosphorArrowsOutSimple } from '@phosphor-icons/react/dist/csr/ArrowsOutSimple';
import { At as PhosphorAt } from '@phosphor-icons/react/dist/csr/At';
import { Bed as PhosphorBed } from '@phosphor-icons/react/dist/csr/Bed';
import { Bell as PhosphorBell } from '@phosphor-icons/react/dist/csr/Bell';
import { Buildings as PhosphorBuildings } from '@phosphor-icons/react/dist/csr/Buildings';
import { CalendarBlank as PhosphorCalendarBlank } from '@phosphor-icons/react/dist/csr/CalendarBlank';
import { CalendarCheck as PhosphorCalendarCheck } from '@phosphor-icons/react/dist/csr/CalendarCheck';
import { CalendarDots as PhosphorCalendarDots } from '@phosphor-icons/react/dist/csr/CalendarDots';
import { Camera as PhosphorCamera } from '@phosphor-icons/react/dist/csr/Camera';
import { Car as PhosphorCar } from '@phosphor-icons/react/dist/csr/Car';
import { CaretDown as PhosphorCaretDown } from '@phosphor-icons/react/dist/csr/CaretDown';
import { CaretLeft as PhosphorCaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRight as PhosphorCaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { ChatCircle as PhosphorChatCircle } from '@phosphor-icons/react/dist/csr/ChatCircle';
import { Check as PhosphorCheck } from '@phosphor-icons/react/dist/csr/Check';
import { CheckCircle as PhosphorCheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle';
import { Checks as PhosphorChecks } from '@phosphor-icons/react/dist/csr/Checks';
import { Circle as PhosphorCircle } from '@phosphor-icons/react/dist/csr/Circle';
import { CircleNotch as PhosphorCircleNotch } from '@phosphor-icons/react/dist/csr/CircleNotch';
import { ClipboardText as PhosphorClipboardText } from '@phosphor-icons/react/dist/csr/ClipboardText';
import { Clock as PhosphorClock } from '@phosphor-icons/react/dist/csr/Clock';
import { CloudArrowUp as PhosphorCloudArrowUp } from '@phosphor-icons/react/dist/csr/CloudArrowUp';
import { Compass as PhosphorCompass } from '@phosphor-icons/react/dist/csr/Compass';
import { Copy as PhosphorCopy } from '@phosphor-icons/react/dist/csr/Copy';
import { DeviceMobile as PhosphorDeviceMobile } from '@phosphor-icons/react/dist/csr/DeviceMobile';
import { DownloadSimple as PhosphorDownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { Drop as PhosphorDrop } from '@phosphor-icons/react/dist/csr/Drop';
import { Envelope as PhosphorEnvelope } from '@phosphor-icons/react/dist/csr/Envelope';
import { EnvelopeOpen as PhosphorEnvelopeOpen } from '@phosphor-icons/react/dist/csr/EnvelopeOpen';
import { EnvelopeSimple as PhosphorEnvelopeSimple } from '@phosphor-icons/react/dist/csr/EnvelopeSimple';
import { Eye as PhosphorEye } from '@phosphor-icons/react/dist/csr/Eye';
import { EyeSlash as PhosphorEyeSlash } from '@phosphor-icons/react/dist/csr/EyeSlash';
import { FileMagnifyingGlass as PhosphorFileMagnifyingGlass } from '@phosphor-icons/react/dist/csr/FileMagnifyingGlass';
import { FileText as PhosphorFileText } from '@phosphor-icons/react/dist/csr/FileText';
import { Flag as PhosphorFlag } from '@phosphor-icons/react/dist/csr/Flag';
import { FloppyDisk as PhosphorFloppyDisk } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { ForkKnife as PhosphorForkKnife } from '@phosphor-icons/react/dist/csr/ForkKnife';
import { Funnel as PhosphorFunnel } from '@phosphor-icons/react/dist/csr/Funnel';
import { GearSix as PhosphorGearSix } from '@phosphor-icons/react/dist/csr/GearSix';
import { Gift as PhosphorGift } from '@phosphor-icons/react/dist/csr/Gift';
import { Globe as PhosphorGlobe } from '@phosphor-icons/react/dist/csr/Globe';
import { GoogleLogo as PhosphorGoogleLogo } from '@phosphor-icons/react/dist/csr/GoogleLogo';
import { Heart as PhosphorHeart } from '@phosphor-icons/react/dist/csr/Heart';
import { House as PhosphorHouse } from '@phosphor-icons/react/dist/csr/House';
import { HouseLine as PhosphorHouseLine } from '@phosphor-icons/react/dist/csr/HouseLine';
import { Image as PhosphorImage } from '@phosphor-icons/react/dist/csr/Image';
import { Images as PhosphorImages } from '@phosphor-icons/react/dist/csr/Images';
import { Info as PhosphorInfo } from '@phosphor-icons/react/dist/csr/Info';
import { Key as PhosphorKey } from '@phosphor-icons/react/dist/csr/Key';
import { Lightning as PhosphorLightning } from '@phosphor-icons/react/dist/csr/Lightning';
import { List as PhosphorList } from '@phosphor-icons/react/dist/csr/List';
import { Lock as PhosphorLock } from '@phosphor-icons/react/dist/csr/Lock';
import { LockKey as PhosphorLockKey } from '@phosphor-icons/react/dist/csr/LockKey';
import { MagnifyingGlass as PhosphorMagnifyingGlass } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { MapPin as PhosphorMapPin } from '@phosphor-icons/react/dist/csr/MapPin';
import { Money as PhosphorMoney } from '@phosphor-icons/react/dist/csr/Money';
import { NotePencil as PhosphorNotePencil } from '@phosphor-icons/react/dist/csr/NotePencil';
import { PaperPlaneTilt as PhosphorPaperPlaneTilt } from '@phosphor-icons/react/dist/csr/PaperPlaneTilt';
import { PauseCircle as PhosphorPauseCircle } from '@phosphor-icons/react/dist/csr/PauseCircle';
import { PencilLine as PhosphorPencilLine } from '@phosphor-icons/react/dist/csr/PencilLine';
import { PencilSimple as PhosphorPencilSimple } from '@phosphor-icons/react/dist/csr/PencilSimple';
import { Phone as PhosphorPhone } from '@phosphor-icons/react/dist/csr/Phone';
import { PlayCircle as PhosphorPlayCircle } from '@phosphor-icons/react/dist/csr/PlayCircle';
import { Plus as PhosphorPlus } from '@phosphor-icons/react/dist/csr/Plus';
import { Printer as PhosphorPrinter } from '@phosphor-icons/react/dist/csr/Printer';
import { Prohibit as PhosphorProhibit } from '@phosphor-icons/react/dist/csr/Prohibit';
import { Question as PhosphorQuestion } from '@phosphor-icons/react/dist/csr/Question';
import { SealCheck as PhosphorSealCheck } from '@phosphor-icons/react/dist/csr/SealCheck';
import { ShareNetwork as PhosphorShareNetwork } from '@phosphor-icons/react/dist/csr/ShareNetwork';
import { Shield as PhosphorShield } from '@phosphor-icons/react/dist/csr/Shield';
import { ShieldCheck as PhosphorShieldCheck } from '@phosphor-icons/react/dist/csr/ShieldCheck';
import { ShieldSlash as PhosphorShieldSlash } from '@phosphor-icons/react/dist/csr/ShieldSlash';
import { ShieldWarning as PhosphorShieldWarning } from '@phosphor-icons/react/dist/csr/ShieldWarning';
import { SignIn as PhosphorSignIn } from '@phosphor-icons/react/dist/csr/SignIn';
import { SignOut as PhosphorSignOut } from '@phosphor-icons/react/dist/csr/SignOut';
import { SlidersHorizontal as PhosphorSlidersHorizontal } from '@phosphor-icons/react/dist/csr/SlidersHorizontal';
import { Sparkle as PhosphorSparkle } from '@phosphor-icons/react/dist/csr/Sparkle';
import { Spinner as PhosphorSpinner } from '@phosphor-icons/react/dist/csr/Spinner';
import { SquaresFour as PhosphorSquaresFour } from '@phosphor-icons/react/dist/csr/SquaresFour';
import { Star as PhosphorStar } from '@phosphor-icons/react/dist/csr/Star';
import { Suitcase as PhosphorSuitcase } from '@phosphor-icons/react/dist/csr/Suitcase';
import { Television as PhosphorTelevision } from '@phosphor-icons/react/dist/csr/Television';
import { Trash as PhosphorTrash } from '@phosphor-icons/react/dist/csr/Trash';
import { Tray as PhosphorTray } from '@phosphor-icons/react/dist/csr/Tray';
import { UploadSimple as PhosphorUploadSimple } from '@phosphor-icons/react/dist/csr/UploadSimple';
import { User as PhosphorUser } from '@phosphor-icons/react/dist/csr/User';
import { UserCheck as PhosphorUserCheck } from '@phosphor-icons/react/dist/csr/UserCheck';
import { UserCircle as PhosphorUserCircle } from '@phosphor-icons/react/dist/csr/UserCircle';
import { UserPlus as PhosphorUserPlus } from '@phosphor-icons/react/dist/csr/UserPlus';
import { Users as PhosphorUsers } from '@phosphor-icons/react/dist/csr/Users';
import { UsersThree as PhosphorUsersThree } from '@phosphor-icons/react/dist/csr/UsersThree';
import { Warning as PhosphorWarning } from '@phosphor-icons/react/dist/csr/Warning';
import { WarningCircle as PhosphorWarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle';
import { Waves as PhosphorWaves } from '@phosphor-icons/react/dist/csr/Waves';
import { WifiHigh as PhosphorWifiHigh } from '@phosphor-icons/react/dist/csr/WifiHigh';
import { Wind as PhosphorWind } from '@phosphor-icons/react/dist/csr/Wind';
import { X as PhosphorX } from '@phosphor-icons/react/dist/csr/X';
import { XCircle as PhosphorXCircle } from '@phosphor-icons/react/dist/csr/XCircle';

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
export const Download = withPhosphorWeight(PhosphorDownloadSimple);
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
export const Images = withPhosphorWeight(PhosphorImages);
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
export const Maximize2 = withPhosphorWeight(PhosphorArrowsOutSimple);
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

/** Minimal left-hand sidebar toggle icon matching the prototype right-panel icon. */
export const PanelLeft: LucideIcon = ({ className, weight, ...props }) => (
  <svg
    viewBox="0 0 256 256"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    {...props}
  >
    {weight === 'duotone' ? (
      <path
        d="M98 44H74C53.0132 44 36 61.0132 36 82V174C36 194.987 53.0132 212 74 212H98V44Z"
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
      x1="98"
      y1="44"
      x2="98"
      y2="212"
      stroke="currentColor"
      strokeWidth="18"
    />
  </svg>
);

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
export const Printer = withPhosphorWeight(PhosphorPrinter);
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
