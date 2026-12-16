// انواع داده بین سرور و کلاینت (DTO)

export type Role = "SUPER_ADMIN" | "GARAGE_ADMIN" | "STAFF";

export type SessionUserDTO = {
  id: string;
  username: string;
  fullName: string;
  role: string;
  garageId: string | null;
  garageName: string | null;
};

export type PlanDTO = {
  id: string;
  title: string;
  durationMonths: number;
  price: number;
  discountPercent: number; // درصد تخفیف — بیشتر از صفر یعنی قیمت فروش با تخفیف
  isActive: boolean;
};

export type GarageDTO = {
  id: string;
  name: string;
  ownerName: string | null;
  phone: string | null;
  address: string | null;
  createdAt: string;
  accessBlocked: boolean;
  blockReason: string | null;
  slug: string | null; // لینک اختصاصی صفحه عمومی (/g/<slug>) — خالی یعنی صفحه ندارد
  showInDirectory: boolean; // نمایش در لیست عمومی پورتال مشتریان
  activeSubscription: {
    id: string;
    planTitle: string | null;
    amount: number;
    start: string;
    end: string;
    status: string;
    daysLeft: number | null;
  } | null;
  usersCount: number;
};

export type SubscriptionDTO = {
  id: string;
  garageId: string;
  garageName: string;
  planId: string | null;
  planTitle: string | null;
  planDurationMonths: number | null;
  amount: number;
  start: string;
  end: string;
  status: string;
  renewedFromId: string | null;
  paymentRef: string | null;
  wantsDedicatedLink: boolean; // تعمیرگاه هنگام خرید/تمدید لینک اختصاصی خواسته است
  contractAcceptedAt: string | null;
  adminNote: string | null;
  createdAt: string;
};

export type PaymentDTO = {
  id: string;
  garageId: string;
  garageName: string;
  subscriptionId: string | null;
  amount: number;
  method: string;
  status: string;
  note: string | null;
  paidAt: string | null;
  createdAt: string;
};

export type CustomerDTO = {
  id: string;
  fullName: string;
  phone: string;
  address: string | null;
  notes: string | null;
  createdAt: string;
  vehiclesCount: number;
  intakesCount: number;
};

export type VehicleDTO = {
  id: string;
  customerId: string;
  customerName: string;
  make: string;
  model: string;
  trim: string | null;
  year: number | null;
  color: string | null;
  plate: string | null;
  vin: string | null;
  engineNo: string | null;
  fuelType: string | null;
  gearbox: string | null;
  mileage: number | null;
  notes: string | null;
  createdAt: string;
};

export type InvoiceItemDTO = {
  id: string;
  itemType: string;
  title: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
};

export type IntakePaymentDTO = {
  id: string;
  amount: number;
  note: string | null;
  createdAt: string;
};

export type InvoiceFileDTO = {
  id: string;
  fileName: string;
  size: number;
  createdAt: string;
};

// ---------- قطعات و خدمات انبار ----------

export type PartDTO = {
  id: string;
  title: string;
  kind: string; // PART | SERVICE
  unitPrice: number;
  buyPrice: number | null; // آخرین قیمت خرید
  stock: number; // موجودی فعلی انبار
  minStock: number; // حد هشدار کمبود موجودی
  note: string | null;
  createdAt: string;
};

// ---------- نشست‌ها و امنیت ورود ----------

export type SessionRowDTO = {
  id: string;
  userId: string;
  userName: string;
  role: string;
  deviceLabel: string | null; // مثل «موبایل اندروید — کروم»
  ip: string | null;
  userAgent: string | null;
  createdAt: string; // زمان ورود
  lastSeenAt: string; // آخرین فعالیت
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
  isCurrent: boolean; // نشست همین دستگاه
};

// ---------- اسناد مالی و انبار: فاکتور خرید و حرکات موجودی ----------

export type PurchaseItemDTO = {
  id: string;
  partId: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
};

export type PurchaseFileDTO = {
  id: string;
  fileName: string;
  size: number;
  mime: string;
  createdAt: string;
};

export type PurchaseInvoiceDTO = {
  id: string;
  vendorName: string;
  vendorPhone: string | null;
  status: string; // DRAFT | FINALIZED | CANCELLED
  total: number;
  paymentStatus: string; // UNPAID | PAID
  note: string | null;
  finalizedAt: string | null;
  createdAt: string;
  items: PurchaseItemDTO[];
  files: PurchaseFileDTO[];
};

export type StockMovementDTO = {
  id: string;
  kind: string; // INIT | MANUAL_IN | PURCHASE | PURCHASE_REVERSE | SALE | SALE_REVERSE
  qty: number; // قدر مطلق
  delta: number; // اثر روی موجودی (علامت‌دار)
  refType: string | null;
  refId: string | null;
  note: string | null;
  createdAt: string;
};

// ---------- تنظیمات اختصاصی تعمیرگاه ----------

export type GarageSettingsDTO = {
  logoData: string | null; // base64 بدون پیشوند
  logoMime: string | null;
  invoiceFooter: string | null;
  supportPhone: string | null;
  supportText: string | null;
};

// ---------- نمودار آماری داشبورد ----------

export type AnalyticsBucketDTO = { label: string; intakes: number; revenue: number };
export type AnalyticsDTO = {
  week: AnalyticsBucketDTO[]; // ۷ روز اخیر
  month: AnalyticsBucketDTO[]; // ۳۰ روز اخیر
  year: AnalyticsBucketDTO[]; // ۱۲ ماه اخیر
};

// ---------- پشتیبانی ----------

export type SupportMessageDTO = { id: string; sender: string; body: string; createdAt: string };
export type SupportThreadDTO = {
  id: string;
  portalName: string;
  portalPhone: string;
  lastAt: string;
  messages: SupportMessageDTO[];
};
export type PlatformTicketDTO = {
  id: string;
  garageId: string;
  garageName: string;
  sender: string; // garage | admin
  body: string;
  createdAt: string;
};

export type IntakeDTO = {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string | null;
  status: string;
  problemDesc: string | null;
  diagnosis: string | null;
  mileageIn: number | null;
  mileageOut: number | null;
  receivedAt: string;
  deliveredAt: string | null;
  discount: number;
  paidAmount: number;
  invoiceNotes: string | null;
  shareInvoice: boolean;
  items: InvoiceItemDTO[];
  payments: IntakePaymentDTO[]; // تاریخچه پرداخت‌های جزئی فاکتور
  photos: PortalPhotoDTO[];
  invoiceFiles: InvoiceFileDTO[];
};

export type GarageStatsDTO = {
  customersCount: number;
  vehiclesCount: number;
  openIntakes: number;
  readyIntakes: number;
  monthRevenue: number;
  pendingBookings: number;
};

export type AdminStatsDTO = {
  garagesCount: number;
  activeSubscriptions: number;
  totalRevenue: number;
  monthRevenue: number;
};

export type AdminData = {
  stats: AdminStatsDTO;
  garages: GarageDTO[];
  plans: PlanDTO[];
  subscriptions: SubscriptionDTO[];
  payments: PaymentDTO[];
  paymentInfo: string | null;
  sms: {
    apiKey: string | null; // کلید API سرویس پیامک (خالی = حالت آزمایشی)
    sender: string | null; // خط ارسال (اختیاری)
  };
  portalAccounts: PortalAccountDTO[];
  platformTickets: PlatformTicketDTO[];
  platformSettings: {
    phone: string; // شماره تماس پشتیبانی مدیر سیستم
    text: string; // متن دلخواه مدیر سیستم برای تعمیرگاه‌ها
    invoiceBranding: boolean; // نمایش نام/پشتیبانی سایت روی فاکتورها
  };
};

export type PortalAccountDTO = {
  id: string;
  fullName: string;
  phone: string;
  createdAt: string;
  bookingsCount: number;
  garages: string[];
};

export type BookingDTO = {
  id: string;
  garageId: string;
  customerName: string;
  customerPhone: string;
  date: string;
  slot: string;
  problem: string;
  vehicleLabel: string;
  status: string;
  intakeId: string | null;
  garageReply: string | null;
  rejectReason: string | null;
  createdAt: string;
};

export type StaffUserDTO = {
  id: string;
  username: string;
  fullName: string;
  role: string;
  createdAt: string;
};

export type GarageData = {
  garage: { id: string; name: string; ownerName: string | null; phone: string | null; address: string | null };
  stats: GarageStatsDTO;
  subscription: SubscriptionDTO | null;
  subRequests: SubscriptionDTO[]; // درخواست‌های در انتظار/ردشده اخیر
  plans: PlanDTO[]; // پلن‌های فعال برای خرید
  access: {
    blocked: boolean; // بلاک دستی توسط مدیر
    reason: string | null;
    hasActive: boolean; // اشتراک فعال دارد؟
    daysLeft: number | null;
  };
  paymentInfo: string | null; // اطلاعات پرداخت مدیر (شماره کارت...)
  customers: CustomerDTO[];
  vehicles: VehicleDTO[];
  intakes: IntakeDTO[];
  bookings: BookingDTO[];
  parts: PartDTO[]; // انبار قطعات و خدمات
  purchases: PurchaseInvoiceDTO[]; // فاکتورهای خرید (اسناد مالی و انبار)
  staff: StaffUserDTO[]; // حساب‌های کاربری تعمیرگاه
  settings: GarageSettingsDTO; // لوگو، فاکتور، پشتیبانی
  analytics: AnalyticsDTO; // نمودار پذیرش و درآمد
  supportThreads: SupportThreadDTO[]; // گفت‌وگو با مشتریان
  platformTickets: PlatformTicketDTO[]; // تیکت با مدیر کل سیستم
  platformSupport: {
    phone: string;
    text: string;
    invoiceBranding: boolean; // نمایش نام سایت روی فاکتورها (تنظیم مدیر کل)
  }; // اطلاعات پشتیبانی مدیر سیستم
};

// ---------- پورتال مشتریان ----------

export type PortalPhotoDTO = {
  id: string;
  mime: string;
  thumb: string;
  caption: string | null;
};

export type PortalGarageDTO = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  workStart: string;
  workEnd: string;
  slotMinutes: number;
  slotCapacity: number;
  days: DayScheduleLite[];
  logoData: string | null; // لوگوی تعمیرگاه برای فاکتور و صفحه
  logoMime: string | null;
  invoiceFooter: string | null;
};

export type DayScheduleLite = {
  iso: string;
  jalali: string;
  weekday: string;
  slots: { time: string; free: number }[];
};

export type PortalVehicleDTO = {
  id: string;
  garageId: string;
  garageName: string;
  make: string;
  model: string;
  trim: string | null;
  year: number | null;
  color: string | null;
  plate: string | null;
  mileage: number | null;
  intakes: PortalIntakeDTO[];
};

export type PortalIntakeDTO = {
  id: string;
  garageName: string;
  status: string;
  customerName: string; // برای فاکتور رسمی پورتال
  customerPhone: string;
  vehicleLabel: string;
  problemDesc: string | null;
  diagnosis: string | null;
  mileageIn: number | null; // کیلومتر ورود خودرو (نمایش به مشتری)
  mileageOut: number | null; // کیلومتر خروج خودرو (نمایش به مشتری)
  receivedAt: string;
  deliveredAt: string | null;
  discount: number;
  paidAmount: number;
  invoiceNotes: string | null;
  shareInvoice: boolean; // فاکتور سایت برای مشتری به اشتراک گذاشته شده؟
  items: InvoiceItemDTO[];
  photos: PortalPhotoDTO[];
  invoiceFiles: InvoiceFileDTO[];
};

export type PortalBookingDTO = {
  id: string;
  garageId: string;
  garageName: string;
  date: string;
  slot: string;
  problem: string;
  vehicleLabel: string;
  status: string;
  intakeId: string | null;
  garageReply: string | null; // پیام تعمیرگاه هنگام تأیید
  rejectReason: string | null; // دلیل رد شدن
  createdAt: string;
};

export type PortalThreadDTO = {
  id: string;
  garageId: string;
  garageName: string;
  garagePhone: string | null;
  supportPhone: string | null; // شماره پشتیبانی اعلامی تعمیرگاه
  supportText: string | null; // متن دلخواه پشتیبانی تعمیرگاه
  lastAt: string;
  messages: SupportMessageDTO[];
};

export type PortalData = {
  account: { fullName: string; phone: string };
  garages: PortalGarageDTO[];
  vehicles: PortalVehicleDTO[];
  bookings: PortalBookingDTO[];
  support: PortalThreadDTO[]; // گفت‌وگوهای پشتیبانی با تعمیرگاه‌ها
  invoiceBranding: boolean; // نام سایت روی فاکتورها (تنظیم مدیر کل)
  platformPhone: string; // شماره پشتیبانی مدیر کل سیستم
};
