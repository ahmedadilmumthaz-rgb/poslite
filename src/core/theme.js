// BoliFlow Design System — Design Tokens
// Every BoliFlow product (POS, Invoice, Inventory, ERP) uses these tokens.

export const theme = {
  colors: {
    // Brand
    primary: "#f97316",
    primaryDark: "#ea580c",
    primaryLight: "#fff7ed",

    // Background
    background: "#f8fafc",
    surface: "#ffffff",

    // Text
    text: "#0f172a",
    muted: "#64748b",

    // Semantic
    success: "#22c55e",
    successLight: "#f0fdf4",
    warning: "#f59e0b",
    warningLight: "#fffbeb",
    danger: "#ef4444",
    dangerLight: "#fef2f2",
    info: "#3b82f6",
    infoLight: "#eff6ff",

    // Neutral
    border: "#e2e8f0",
    borderLight: "#f1f5f9",
    disabled: "#cbd5e1",

    // Payment
    cash: "#22c55e",
    card: "#6366f1",
    qr: "#ec4899",

    // Order Types
    takeout: "#f97316",
    dineIn: "#a855f7",
    delivery: "#3b82f6",

    // Status
    new: "#ef4444",
    preparing: "#f59e0b",
    ready: "#22c55e",
    completed: "#64748b"
  },

  radius: {
    none: "0",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "20px",
    "2xl": "24px",
    "3xl": "32px",
    full: "9999px"
  },

  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "20px",
    "2xl": "24px",
    "3xl": "32px",
    "4xl": "40px"
  },

  typography: {
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    sizes: {
      xs: "11px",
      sm: "12px",
      base: "14px",
      md: "16px",
      lg: "18px",
      xl: "20px",
      "2xl": "24px",
      "3xl": "30px"
    },
    weights: {
      normal: "400",
      medium: "500",
      semibold: "600",
      bold: "700",
      extrabold: "800",
      black: "900"
    }
  },

  shadows: {
    none: "none",
    sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
    md: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
    lg: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
    xl: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
    primary: "0 10px 15px -3px rgb(249 115 22 / 0.25)"
  },

  transitions: {
    fast: "150ms cubic-bezier(0.4, 0, 0.2, 1)",
    base: "200ms cubic-bezier(0.4, 0, 0.2, 1)",
    slow: "300ms cubic-bezier(0.4, 0, 0.2, 1)"
  }
};

// Tailwind class generators using tokens
export const btnClasses = {
  primary: `h-12 px-6 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 transition active:scale-[0.98] flex items-center justify-center gap-2`,
  secondary: `h-12 px-6 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition flex items-center justify-center gap-2`,
  danger: `h-12 px-6 rounded-2xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-sm border border-red-200 transition flex items-center justify-center gap-2`,
  ghost: `h-10 px-4 rounded-xl hover:bg-slate-100 text-slate-600 font-semibold text-xs transition flex items-center justify-center gap-2`,
  icon: `w-10 h-10 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center transition`,
  iconDanger: `w-10 h-10 rounded-xl hover:bg-red-50 hover:text-red-500 text-slate-400 flex items-center justify-center transition`
};

export const cardClasses = {
  base: `bg-white rounded-3xl border border-slate-100 shadow-sm`,
  interactive: `bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition cursor-pointer`,
  flat: `bg-slate-50 rounded-2xl border border-slate-100`
};

export const inputClasses = {
  base: `w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none transition`,
  lg: `w-full h-12 rounded-2xl border border-slate-200 px-4 text-base font-semibold focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none transition`,
  textarea: `w-full p-3 rounded-xl border border-slate-200 text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none transition resize-none`
};

export const badgeClasses = {
  primary: `px-2.5 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-600 border border-orange-200`,
  success: `px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200`,
  warning: `px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200`,
  danger: `px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-600 border border-red-200`,
  neutral: `px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200`,
  dark: `px-2.5 py-1 rounded-full text-xs font-black bg-slate-900 text-white`
};

// Pill count badge (compact, solid fill for counts).
// Same variant set as badgeClasses but solid-fill for dense number contexts.
export const countBadgeClasses = {
  primary: `px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-500 text-white`,
  success: `px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-white`,
  warning: `px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white`,
  danger: `px-2 py-0.5 rounded-full text-[10px] font-black bg-red-500 text-white`,
  neutral: `px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700`
};

export const modalSizes = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl'
};

export const modalClasses = {
  overlay: `fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in`,
  panel: `bg-white rounded-3xl w-full shadow-2xl animate-scale-up border border-slate-100 max-h-[90vh] flex flex-col`,
  header: `flex items-center justify-between px-6 py-5 border-b border-slate-100 shrink-0`,
  title: `text-xl font-extrabold text-slate-900`,
  close: `w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center transition`,
  body: `px-6 py-5 overflow-y-auto flex-1`,
  footer: `px-6 py-4 border-t border-slate-100 shrink-0`
};

export const statClasses = {
  card: `bg-white rounded-3xl p-6 border border-slate-100 shadow-sm`,
  content: `min-w-0 flex-1`,
  label: `text-xs font-bold uppercase text-slate-400 tracking-wider`,
  value: `text-xl sm:text-2xl font-extrabold text-slate-900 mt-2 break-words leading-tight`,
  subtext: `text-xs font-semibold mt-1`,
  icon: `w-12 h-12 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center text-xl shrink-0`
};

export const tableClasses = {
  shell: `bg-white rounded-3xl border border-slate-100 shadow-sm overflow-x-auto`,
  headerRow: `bg-slate-50 border-b border-slate-100 text-slate-400 uppercase text-[11px] font-bold tracking-wider`,
  headerCell: `px-6 py-4`,
  row: `hover:bg-slate-50/80 transition border-b border-slate-100`,
  cell: `px-6 py-4`,
  emptyRow: `py-12 text-center text-slate-400 text-sm`,
  emptyIcon: `w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto text-2xl mb-3`
};
