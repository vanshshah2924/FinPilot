// FINPILOT EXPANDED ICON COVERAGE V2

import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Award,
  Briefcase,
  Banknote,
  Coins,
  ChartLine,
  Laptop,
  Gift,
  Percent,
  TrendingUp,
  Landmark,
  Wallet,
  Repeat,
  Undo2,
  House,
  Tag,
  Tags,
  ShoppingCart,
  ShoppingBag,
  Utensils,
  Car,
  Fuel,
  Bus,
  Train,
  Plane,
  Receipt,
  Zap,
  Smartphone,
  Wifi,
  Film,
  Music,
  HeartPulse,
  Pill,
  GraduationCap,
  BookOpen,
  CreditCard,
  PiggyBank,
  CircleDollarSign,
  Shield,
  Heart,
  Shirt,
  Coffee,
  Building2,
  HandCoins,
  CircleHelp,
  MoreHorizontal,
  Home,
  Stethoscope,
  WalletCards,
  Dumbbell,
  Gamepad2,
  Scissors,
  Wrench,
  Package,
  FileText,
  RefreshCw,
  CalendarDays,
  Globe,
  Monitor
,
  ShoppingBasket,
  User,
  Clock,
  Armchair,
  Refrigerator,
  PaintRoller,
  Users,
  PartyPopper,
  PawPrint,
  Route,
  CarFront,
  Hospital,
  Baby,
  Glasses,
  TriangleAlert,
  Hotel
} from "lucide-react";

const ICONS = Object.freeze({
  "shopping-basket": ShoppingBasket,
  "user": User,
  "clock": Clock,
  "armchair": Armchair,
  "refrigerator": Refrigerator,
  "paint-roller": PaintRoller,
  "users": Users,
  "party-popper": PartyPopper,
  "paw-print": PawPrint,
  "route": Route,
  "car-front": CarFront,
  "hospital": Hospital,
  "baby": Baby,
  "glasses": Glasses,
  "triangle-alert": TriangleAlert,
  "hotel": Hotel,
  "arrow-down-left": ArrowDownLeft,
  "arrow-up-right": ArrowUpRight,
  "arrow-left-right": ArrowLeftRight,
  award: Award,
  briefcase: Briefcase,
  banknote: Banknote,
  coins: Coins,
  "chart-line": ChartLine,
  "line-chart": ChartLine,
  laptop: Laptop,
  gift: Gift,
  percent: Percent,
  "trending-up": TrendingUp,
  landmark: Landmark,
  wallet: Wallet,
  repeat: Repeat,
  "undo-2": Undo2,
  undo: Undo2,
  house: House,
  home: Home,
  tag: Tag,
  tags: Tags,
  "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag,
  utensils: Utensils,
  car: Car,
  fuel: Fuel,
  bus: Bus,
  train: Train,
  plane: Plane,
  receipt: Receipt,
  zap: Zap,
  smartphone: Smartphone,
  wifi: Wifi,
  film: Film,
  music: Music,
  "heart-pulse": HeartPulse,
  pill: Pill,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  "credit-card": CreditCard,
  "piggy-bank": PiggyBank,
  "circle-dollar-sign": CircleDollarSign,
  "dollar-sign": CircleDollarSign,
  shield: Shield,
  heart: Heart,
  shirt: Shirt,
  coffee: Coffee,
  "building-2": Building2,
  building: Building2,
  "hand-coins": HandCoins,
  "circle-help": CircleHelp,
  "help-circle": CircleHelp,
  "more-horizontal": MoreHorizontal,
  stethoscope: Stethoscope,
  "wallet-cards": WalletCards,
  dumbbell: Dumbbell,
  "gamepad-2": Gamepad2,
  scissors: Scissors,
  wrench: Wrench,
  package: Package,
  "file-text": FileText,
  "refresh-cw": RefreshCw,
  "calendar-days": CalendarDays,
  globe: Globe,
  monitor: Monitor
});

export default function CategoryIcon({
  value,
  size = 22
}) {
  const raw =
    typeof value === "string" ? value.trim() : "";

  const key = raw.toLowerCase();

  if (Object.prototype.hasOwnProperty.call(ICONS, key)) {
    const Icon = ICONS[key];

    return (
      <Icon
        size={size}
        strokeWidth={1.8}
        className="fp-category-icon"
        aria-hidden="true"
      />
    );
  }

  if (
    raw.length <= 24 &&
    /\p{Extended_Pictographic}/u.test(raw) &&
    !/[a-zA-Z]/.test(raw)
  ) {
    return (
      <span
        className="fp-category-emoji"
        aria-hidden="true"
      >
        {raw}
      </span>
    );
  }

  return (
    <Tag
      size={size}
      strokeWidth={1.8}
      className="fp-category-icon"
      aria-hidden="true"
    />
  );
}
