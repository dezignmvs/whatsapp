import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CountryCode {
  iso: string;
  name: string;
  dial: string;
  flag: string;
}

export const COUNTRY_CODES: CountryCode[] = [
  { iso: "IN", name: "India", dial: "+91", flag: "🇮🇳" },
  { iso: "US", name: "United States", dial: "+1", flag: "🇺🇸" },
  { iso: "GB", name: "United Kingdom", dial: "+44", flag: "🇬🇧" },
  { iso: "AE", name: "United Arab Emirates", dial: "+971", flag: "🇦🇪" },
  { iso: "SA", name: "Saudi Arabia", dial: "+966", flag: "🇸🇦" },
  { iso: "SG", name: "Singapore", dial: "+65", flag: "🇸🇬" },
  { iso: "AU", name: "Australia", dial: "+61", flag: "🇦🇺" },
  { iso: "CA", name: "Canada", dial: "+1", flag: "🇨🇦" },
  { iso: "DE", name: "Germany", dial: "+49", flag: "🇩🇪" },
  { iso: "FR", name: "France", dial: "+33", flag: "+33" === "+33" ? "🇫🇷" : "" },
  { iso: "PK", name: "Pakistan", dial: "+92", flag: "🇵🇰" },
  { iso: "BD", name: "Bangladesh", dial: "+880", flag: "🇧🇩" },
  { iso: "LK", name: "Sri Lanka", dial: "+94", flag: "🇱🇰" },
  { iso: "NP", name: "Nepal", dial: "+977", flag: "🇳🇵" },
  { iso: "MY", name: "Malaysia", dial: "+60", flag: "🇲🇾" },
  { iso: "ID", name: "Indonesia", dial: "+62", flag: "🇮🇩" },
  { iso: "PH", name: "Philippines", dial: "+63", flag: "🇵🇭" },
  { iso: "TH", name: "Thailand", dial: "+66", flag: "🇹🇭" },
  { iso: "VN", name: "Vietnam", dial: "+84", flag: "🇻🇳" },
  { iso: "JP", name: "Japan", dial: "+81", flag: "🇯🇵" },
  { iso: "KR", name: "South Korea", dial: "+82", flag: "🇰🇷" },
  { iso: "CN", name: "China", dial: "+86", flag: "🇨🇳" },
  { iso: "BR", name: "Brazil", dial: "+55", flag: "🇧🇷" },
  { iso: "MX", name: "Mexico", dial: "+52", flag: "🇲🇽" },
  { iso: "ES", name: "Spain", dial: "+34", flag: "🇪🇸" },
  { iso: "IT", name: "Italy", dial: "+39", flag: "🇮🇹" },
  { iso: "NL", name: "Netherlands", dial: "+31", flag: "🇳🇱" },
  { iso: "CH", name: "Switzerland", dial: "+41", flag: "🇨🇭" },
  { iso: "SE", name: "Sweden", dial: "+46", flag: "🇸🇪" },
  { iso: "ZA", name: "South Africa", dial: "+27", flag: "🇿🇦" },
  { iso: "NG", name: "Nigeria", dial: "+234", flag: "🇳🇬" },
  { iso: "KE", name: "Kenya", dial: "+254", flag: "🇰🇪" },
  { iso: "EG", name: "Egypt", dial: "+20", flag: "🇪🇬" },
  { iso: "TR", name: "Turkey", dial: "+90", flag: "🇹🇷" },
  { iso: "QA", name: "Qatar", dial: "+974", flag: "🇶🇦" },
  { iso: "KW", name: "Kuwait", dial: "+965", flag: "🇰🇼" },
  { iso: "OM", name: "Oman", dial: "+968", flag: "🇴🇲" },
  { iso: "BH", name: "Bahrain", dial: "+973", flag: "🇧🇭" },
  { iso: "NZ", name: "New Zealand", dial: "+64", flag: "🇳🇿" },
];

interface CountryPhoneInputProps {
  countryDial: string;
  onCountryDialChange: (dial: string) => void;
  phoneNumber: string;
  onPhoneNumberChange: (num: string) => void;
  id?: string;
}

export function CountryPhoneInput({
  countryDial,
  onCountryDialChange,
  phoneNumber,
  onPhoneNumberChange,
  id,
}: CountryPhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedCountry = useMemo(
    () => COUNTRY_CODES.find((c) => c.dial === countryDial) || COUNTRY_CODES[0],
    [countryDial]
  );

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dial.includes(q) ||
        c.iso.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setSearch("");
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative flex w-full items-center">
      {/* Country Code Selector Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-10 shrink-0 items-center gap-1.5 rounded-l-xl border border-r-0 border-input bg-slate-50 px-3 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
        )}
        title="Select country code"
      >
        <span className="text-base leading-none">{selectedCountry.flag}</span>
        <span>{selectedCountry.dial}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {/* Typeable Local Phone Number Input */}
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        placeholder="98765 43210"
        value={phoneNumber}
        onChange={(e) => {
          // Allow digits, spaces, and dashes for readability
          const cleaned = e.target.value.replace(/[^\d\s-]/g, "");
          onPhoneNumberChange(cleaned);
        }}
        className="flex h-10 w-full rounded-r-xl border border-input bg-white px-3.5 py-2 text-sm text-foreground shadow-xs transition placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      />

      {/* Searchable Dropdown */}
      {open && (
        <div className="absolute left-0 top-11 z-50 w-72 overflow-hidden rounded-xl border border-border bg-white shadow-xl">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search country or +code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="max-h-56 overflow-y-auto p-1">
            {filteredCountries.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">
                No matching country
              </p>
            ) : (
              filteredCountries.map((c) => {
                const isSelected =
                  c.dial === selectedCountry.dial && c.iso === selectedCountry.iso;
                return (
                  <button
                    key={`${c.iso}-${c.dial}`}
                    type="button"
                    onClick={() => {
                      onCountryDialChange(c.dial);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-slate-100 cursor-pointer",
                      isSelected && "bg-emerald-50 text-emerald-800 font-medium"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="text-sm">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="ml-2 flex items-center gap-1.5 shrink-0 text-slate-500">
                      <span>{c.dial}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
