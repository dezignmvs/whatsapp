import { useEffect, useMemo, useState } from "react";
import { io, Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  Clock,
  ImagePlus,
  Inbox,
  Laptop,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquarePlus,
  Phone,
  QrCode,
  RefreshCw,
  Repeat,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { AuthPage } from "@/components/AuthPage";
import { COUNTRY_CODES, CountryPhoneInput } from "@/components/CountryPhoneInput";
import { API_BASE_URL, apiUrl } from "@/lib/api";
import type {
  AuthUser,
  RepeatOption,
  ScheduledMessage,
  WhatsAppContact,
  WhatsAppState,
} from "@/types/whatsapp";

type NavSection = "overview" | "compose" | "queue" | "devices";

const TEMPLATES = [
  {
    label: "Meeting Reminder",
    text: "Hi! Quick reminder about our meeting today. Looking forward to speaking with you!",
  },
  {
    label: "Follow-up",
    text: "Hey there, just following up on our last conversation. Let me know when you're free to chat!",
  },
  {
    label: "Daily Standup",
    text: "Good morning! Please share your quick updates before our standup.",
  },
];

function formatDateTimeLocal(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatReadableTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatClockTime(isoOrLocal: string) {
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return "Now";
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("pulsewa_token")
  );
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem("pulsewa_user");
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const [waState, setWaState] = useState<WhatsAppState>({
    status: "connecting",
    qr: null,
    device: null,
    devices: [],
    lastError: null,
  });
  const [messages, setMessages] = useState<ScheduledMessage[]>([]);
  const [waContacts, setWaContacts] = useState<WhatsAppContact[]>([]);
  const [socketConnected, setSocketConnected] = useState(false);

  // Navigation & mobile drawer
  const [activeNav, setActiveNav] = useState<NavSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Composer form state
  const [recipientName, setRecipientName] = useState("");
  const [countryDial, setCountryDial] = useState("+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [selectedGroupJid, setSelectedGroupJid] = useState<string | null>(null);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [messageText, setMessageText] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [sendNow, setSendNow] = useState(false);
  const [scheduledAt, setScheduledAt] = useState(() =>
    formatDateTimeLocal(new Date(Date.now() + 10 * 60 * 1000))
  );
  const [repeat, setRepeat] = useState<RepeatOption>("none");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("all");
  const [queueSearch, setQueueSearch] = useState("");

  const cleanDigits = phoneNumber.replace(/\D/g, "");
  const fullRecipient =
    selectedGroupJid || (cleanDigits ? `${countryDial}${cleanDigits}` : "");

  function handleAuthSuccess(newToken: string, newUser: AuthUser) {
    localStorage.setItem("pulsewa_token", newToken);
    localStorage.setItem("pulsewa_user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }

  function handleSignOut() {
    localStorage.removeItem("pulsewa_token");
    localStorage.removeItem("pulsewa_user");
    setToken(null);
    setUser(null);
    setMessages([]);
    setWaContacts([]);
    setWaState({
      status: "connecting",
      qr: null,
      device: null,
      devices: [],
      lastError: null,
    });
  }

  useEffect(() => {
    if (!token) return;

    fetch(apiUrl("/api/auth/me"), {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (res.status === 401) {
          handleSignOut();
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem("pulsewa_user", JSON.stringify(data.user));
        }
      })
      .catch(() => {});

    const syncViaRest = async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [statusRes, msgRes, contactsRes] = await Promise.all([
          fetch(apiUrl("/api/status"), { headers }),
          fetch(apiUrl("/api/messages"), { headers }),
          fetch(apiUrl("/api/contacts"), { headers }),
        ]);
        if (statusRes.ok) setWaState(await statusRes.json());
        if (msgRes.ok) setMessages(await msgRes.json());
        if (contactsRes.ok) setWaContacts(await contactsRes.json());
      } catch {
        // ignore transient wake-up errors
      }
    };

    syncViaRest();
    const fallbackTimer = setInterval(syncViaRest, 6000);

    const socket: Socket = io(API_BASE_URL || undefined, {
      auth: { token },
      transports: ["polling", "websocket"],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    socket.on("connect", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", (err) => {
      if (err.message === "Unauthorized") {
        handleSignOut();
      }
    });
    socket.on("wa:status", (state: WhatsAppState) => setWaState(state));
    socket.on("wa:messages", (list: ScheduledMessage[]) => setMessages(list));
    socket.on("wa:contacts", (list: WhatsAppContact[]) => setWaContacts(list));

    return () => {
      clearInterval(fallbackTimer);
      socket.disconnect();
    };
  }, [token]);

  const stats = useMemo(() => {
    return {
      scheduled: messages.filter((m) => m.status === "scheduled").length,
      sent: messages.filter((m) => m.status === "sent").length,
      failed: messages.filter((m) => m.status === "failed").length,
    };
  }, [messages]);

  const filteredMessages = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return messages.filter((m) => {
      const matchesTab = activeTab === "all" || m.status === activeTab;
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        (m.recipientName || "").toLowerCase().includes(q) ||
        m.recipient.toLowerCase().includes(q) ||
        (m.message || "").toLowerCase().includes(q)
      );
    });
  }, [messages, activeTab, queueSearch]);

  const filteredWaContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return waContacts;
    return waContacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.jid.toLowerCase().includes(q)
    );
  }, [waContacts, contactSearch]);

  function selectWhatsAppContact(contact: WhatsAppContact) {
    if (contact.isGroup) {
      setSelectedGroupJid(contact.jid);
      setPhoneNumber("");
      setRecipientName(contact.name);
    } else {
      setSelectedGroupJid(null);
      const sorted = [...COUNTRY_CODES].sort((a, b) => b.dial.length - a.dial.length);
      const matched = sorted.find((c) => contact.phone.startsWith(c.dial));
      if (matched) {
        setCountryDial(matched.dial);
        setPhoneNumber(contact.phone.slice(matched.dial.length));
      } else {
        setPhoneNumber(contact.phone.replace(/^\+/, ""));
      }
      setRecipientName(contact.name !== contact.phone ? contact.name : "");
    }
    setContactPickerOpen(false);
    setContactSearch("");
  }

  async function handleRefreshQr() {
    if (!token) return;
    await fetch(apiUrl("/api/connect"), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  async function handleDisconnect() {
    if (!token) return;
    await fetch(apiUrl("/api/disconnect"), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  function applyPresetMinutes(minutes: number) {
    setSendNow(false);
    setScheduledAt(formatDateTimeLocal(new Date(Date.now() + minutes * 60 * 1000)));
  }

  function applyTomorrowMorning() {
    setSendNow(false);
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setScheduledAt(formatDateTimeLocal(d));
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  }

  function clearSelectedImage() {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
  }

  async function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!fullRecipient) {
      setFormError("Please enter a phone number or select a WhatsApp contact.");
      return;
    }
    if (!messageText.trim() && !imageFile) {
      setFormError("Please write a message or attach an image to send.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("recipient", fullRecipient);
      formData.append("recipientName", recipientName.trim());
      formData.append("message", messageText.trim());
      formData.append(
        "scheduledAt",
        sendNow ? new Date().toISOString() : new Date(scheduledAt).toISOString()
      );
      formData.append("repeat", sendNow ? "none" : repeat);
      formData.append("sendNow", String(sendNow));
      if (imageFile) {
        formData.append("image", imageFile);
      }

      const res = await fetch(apiUrl("/api/messages"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to schedule message");
      }
      setMessageText("");
      setRecipientName("");
      setPhoneNumber("");
      setSelectedGroupJid(null);
      clearSelectedImage();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteMessage(id: string) {
    if (!token) return;
    await fetch(apiUrl(`/api/messages/${id}`), {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  async function handleSendNow(id: string) {
    if (!token) return;
    await fetch(apiUrl(`/api/messages/${id}/send-now`), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  if (!token || !user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  const isConnected = waState.status === "connected";

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    dot?: "green" | "amber";
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "compose", label: "Schedule Message", icon: CalendarPlus },
    {
      id: "queue",
      label: "Message Queue",
      icon: Inbox,
      badge: stats.scheduled > 0 ? stats.scheduled : undefined,
    },
    {
      id: "devices",
      label: "Linked Devices",
      icon: Smartphone,
      dot: isConnected ? "green" : "amber",
    },
  ];

  const pageMeta: Record<NavSection, { title: string; subtitle: string }> = {
    overview: {
      title: "Workspace Overview",
      subtitle: "Schedule WhatsApp messages, monitor delivery, and manage linked devices.",
    },
    compose: {
      title: "Schedule a Message",
      subtitle: "Craft a WhatsApp message with templates, presets, and recurring rules.",
    },
    queue: {
      title: "Message Queue",
      subtitle: "Inspect upcoming scheduled dispatches, sent history, and retries.",
    },
    devices: {
      title: "Linked Devices & QR",
      subtitle: "Scan the QR code with WhatsApp on your phone to link this workspace.",
    },
  };

  function selectNav(section: NavSection) {
    setActiveNav(section);
    setMobileMenuOpen(false);
  }

  // Reusable QR & Connected Devices Panel (shown in Right Sidebar + Devices view)
  const devicePanel = (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-slate-50/80 pb-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-primary" />
              WhatsApp Linked Device
            </CardTitle>
            <CardDescription className="mt-1 text-xs">
              {isConnected
                ? "Active session synced with your phone."
                : "Scan QR code in WhatsApp → Linked Devices."}
            </CardDescription>
          </div>
          {!isConnected && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshQr}
              title="Generate new QR code"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-5">
        {isConnected && waState.device ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="truncate font-display text-sm font-bold text-slate-900">
                      {waState.device.name}
                    </h4>
                    <Badge variant="default" className="text-[10px]">
                      Connected
                    </Badge>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
                    <Phone className="h-3 w-3 text-emerald-600" />
                    {waState.device.phone}
                  </p>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-emerald-200/70 pt-3 text-[11px]">
                <div>
                  <span className="text-slate-500">Client</span>
                  <p className="font-medium text-slate-800">{waState.device.browser}</p>
                </div>
                <div>
                  <span className="text-slate-500">Linked At</span>
                  <p className="font-medium text-slate-800">
                    {formatReadableTime(waState.device.connectedAt)}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h5 className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <span>Connected Devices ({waState.devices.length})</span>
                <span className="text-emerald-600">Live Sync</span>
              </h5>
              <div className="space-y-2">
                {waState.devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                        <Laptop className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {dev.browser}
                        </p>
                        <p className="text-[11px] text-slate-500">{dev.phone}</p>
                      </div>
                    </div>
                    <Badge variant="default" className="text-[10px]">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {dev.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="w-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={handleDisconnect}
            >
              <LogOut className="h-3.5 w-3.5" />
              Unlink & Disconnect Device
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <div className="relative flex h-56 w-56 items-center justify-center rounded-2xl border-2 border-emerald-500/20 bg-white p-3.5 shadow-[0_12px_32px_-12px_rgba(16,185,129,0.28)]">
              {/* Decorative corner brackets */}
              <span className="absolute left-2.5 top-2.5 h-4 w-4 rounded-tl-md border-l-2 border-t-2 border-emerald-500" />
              <span className="absolute right-2.5 top-2.5 h-4 w-4 rounded-tr-md border-r-2 border-t-2 border-emerald-500" />
              <span className="absolute bottom-2.5 left-2.5 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-emerald-500" />
              <span className="absolute bottom-2.5 right-2.5 h-4 w-4 rounded-br-md border-b-2 border-r-2 border-emerald-500" />

              {waState.qr ? (
                <QRCodeSVG
                  value={waState.qr}
                  size={192}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#0f172a"
                />
              ) : (
                <div className="flex flex-col items-center gap-2.5 text-slate-500">
                  <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
                  <span className="text-xs font-medium">
                    {socketConnected
                      ? "Generating WhatsApp QR..."
                      : "Connecting to backend..."}
                  </span>
                </div>
              )}
            </div>

            {waState.lastError && (
              <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{waState.lastError}</span>
              </div>
            )}

            <div className="mt-4 w-full space-y-2 rounded-xl border border-border bg-slate-50/80 p-3.5 text-left text-xs text-slate-600">
              <p className="font-semibold text-slate-900">How to link your phone:</p>
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  Open <span className="font-medium text-slate-900">WhatsApp</span> on your
                  phone.
                </li>
                <li>
                  Go to <span className="font-medium text-slate-900">Settings</span> →{" "}
                  <span className="font-medium text-slate-900">Linked Devices</span>.
                </li>
                <li>
                  Tap <span className="font-medium text-slate-900">Link a Device</span> and scan.
                </li>
              </ol>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );

  // Live WhatsApp Bubble Preview
  const livePreviewPanel = (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-slate-50/80 py-3.5">
        <CardTitle className="text-sm">Live WhatsApp Preview</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {/* Mini WhatsApp Header */}
        <div className="flex items-center gap-3 bg-[#075E54] px-4 py-3 text-white">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-400/25 text-xs font-bold">
            {(recipientName || fullRecipient || "WA").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">
              {recipientName || fullRecipient || "Recipient Name"}
            </p>
            <p className="text-[10px] text-emerald-100/80">
              {sendNow
                ? "Sending immediately"
                : `Scheduled • ${formatReadableTime(new Date(scheduledAt).toISOString())}`}
            </p>
          </div>
        </div>

        {/* Mini WhatsApp Chat Canvas */}
        <div className="min-h-[140px] bg-[#EFEAE2] p-4">
          <div className="ml-auto max-w-[88%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] p-2 text-xs text-slate-800 shadow-xs">
            {imagePreviewUrl && (
              <img
                src={imagePreviewUrl}
                alt="WhatsApp preview attachment"
                className="mb-2 max-h-40 w-full rounded-xl object-cover"
              />
            )}
            <div className="px-1.5 py-0.5">
              <p className="whitespace-pre-wrap break-words leading-relaxed">
                {messageText.trim() ||
                  (imagePreviewUrl
                    ? ""
                    : "Your scheduled WhatsApp message preview will appear here as you type...")}
              </p>
              <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                <span>{sendNow ? "Now" : formatClockTime(scheduledAt)}</span>
                <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const composerCard = (
    <Card>
      <CardHeader className="border-b border-border/70 bg-slate-50/60 pb-4">
        <CardTitle className="flex items-center gap-2">
          <MessageSquarePlus className="h-4 w-4 text-primary" />
          Compose & Schedule
        </CardTitle>
        <CardDescription>
          Send right away or schedule for an exact date, time, and repeat cycle.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-5 sm:p-6">
        <form onSubmit={handleScheduleSubmit} className="space-y-5">
          {/* WhatsApp Contacts & Chats Search Picker */}
          <div className="relative">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setContactPickerOpen((v) => !v)}
              className="w-full justify-between text-xs text-slate-700"
            >
              <span className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-emerald-600" />
                {selectedGroupJid
                  ? `Selected Group: ${recipientName || selectedGroupJid}`
                  : "Search & Select WhatsApp Contact / Chat"}
              </span>
              <Badge variant={waContacts.length > 0 ? "default" : "secondary"} className="text-[10px]">
                {waContacts.length > 0
                  ? `${waContacts.length} synced`
                  : isConnected
                  ? "Syncing..."
                  : "Link WhatsApp"}
              </Badge>
            </Button>

            {contactPickerOpen && (
              <div className="absolute left-0 right-0 top-10 z-40 overflow-hidden rounded-xl border border-border bg-white shadow-xl">
                <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                  <Search className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search WhatsApp contacts or group chats..."
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    autoFocus
                  />
                </div>
                <div className="max-h-56 overflow-y-auto p-1">
                  {filteredWaContacts.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-400">
                      {isConnected
                        ? "No matching WhatsApp contacts found yet."
                        : "Scan QR & link WhatsApp to load your contacts."}
                    </p>
                  ) : (
                    filteredWaContacts.map((c) => (
                      <button
                        key={c.jid}
                        type="button"
                        onClick={() => selectWhatsAppContact(c)}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition hover:bg-emerald-50 cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge variant="outline" className="shrink-0 text-[10px]">
                            {c.isGroup ? "Group" : "Chat"}
                          </Badge>
                          <span className="truncate font-medium text-slate-900">
                            {c.name}
                          </span>
                        </div>
                        {c.phone && c.name !== c.phone && (
                          <span className="ml-2 shrink-0 text-slate-500">{c.phone}</span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="recipient">Phone Number</Label>
              <CountryPhoneInput
                id="recipient"
                countryDial={countryDial}
                onCountryDialChange={(dial) => {
                  setSelectedGroupJid(null);
                  setCountryDial(dial);
                }}
                phoneNumber={phoneNumber}
                onPhoneNumberChange={(num) => {
                  setSelectedGroupJid(null);
                  setPhoneNumber(num);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="recipientName">Contact Label (optional)</Label>
              <Input
                id="recipientName"
                placeholder="e.g. Alex Johnson"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="message">Message</Label>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setMessageText(tpl.text)}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-100 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
            <Textarea
              id="message"
              placeholder="Write your WhatsApp message or image caption here..."
              className="min-h-[110px] resize-y"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
            />
            <div className="flex justify-end text-[11px] text-muted-foreground">
              {messageText.length} characters
            </div>
          </div>

          {/* Optional Image Attachment */}
          <div className="space-y-2">
            <Label>Image Attachment (optional)</Label>
            {imagePreviewUrl && imageFile ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={imagePreviewUrl}
                    alt={imageFile.name}
                    className="h-14 w-14 shrink-0 rounded-lg border border-border object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {imageFile.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {(imageFile.size / 1024).toFixed(1)} KB • Sent with message caption
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={clearSelectedImage}
                  className="shrink-0 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  title="Remove image"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-4 text-xs font-medium text-slate-600 transition hover:border-emerald-400 hover:bg-emerald-50/40 hover:text-emerald-700">
                <ImagePlus className="h-4 w-4 text-emerald-600" />
                <span>Click to upload an image (PNG, JPG, WebP) to send automatically</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageSelect}
                />
              </label>
            )}
          </div>

          <div className="space-y-4 rounded-xl border border-border bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Send Immediately</p>
                <p className="text-xs text-muted-foreground">
                  Turn off to schedule a future date, time, and repeat rule.
                </p>
              </div>
              <Switch checked={sendNow} onCheckedChange={setSendNow} />
            </div>

            {!sendNow && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => applyPresetMinutes(5)}
                  >
                    In 5 min
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => applyPresetMinutes(60)}
                  >
                    In 1 hour
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={applyTomorrowMorning}
                  >
                    Tomorrow 9:00 AM
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="scheduledAt">Date & Time</Label>
                    <Input
                      id="scheduledAt"
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Repeat</Label>
                    <Select
                      value={repeat}
                      onValueChange={(val) => setRepeat(val as RepeatOption)}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Repeat frequency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Does not repeat</SelectItem>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {formError && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-muted-foreground">
              {isConnected
                ? "Ready to dispatch via your linked WhatsApp device."
                : "Queue messages now — they will send automatically once you link."}
            </p>
            <Button type="submit" disabled={submitting} className="min-w-[168px]">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : sendNow ? (
                <Send className="h-4 w-4" />
              ) : (
                <CalendarClock className="h-4 w-4" />
              )}
              {sendNow ? "Send Now" : "Schedule Message"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );

  const queueCard = (
    <Card>
      <CardHeader className="border-b border-border/70 bg-slate-50/60 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Message Queue</CardTitle>
            <CardDescription>
              Track upcoming scheduled dispatches, recurring jobs, and delivered messages.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search name, phone, message..."
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              className="h-9 pl-9 text-xs"
            />
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-5 sm:p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4 bg-slate-100">
            <TabsTrigger value="all">All ({messages.length})</TabsTrigger>
            <TabsTrigger value="scheduled">Scheduled ({stats.scheduled})</TabsTrigger>
            <TabsTrigger value="sent">Sent ({stats.sent})</TabsTrigger>
            <TabsTrigger value="failed">Failed ({stats.failed})</TabsTrigger>
          </TabsList>

          <TabsContent value={activeTab} className="mt-4 space-y-3">
            {filteredMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 py-12 text-center">
                <CalendarClock className="h-8 w-8 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  No messages in this view
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Schedule your first WhatsApp message using the composer.
                </p>
              </div>
            ) : (
              filteredMessages.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-white p-4 shadow-2xs transition hover:border-slate-300 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {item.recipientName || item.recipient}
                      </span>
                      {item.recipientName && (
                        <span className="text-xs text-muted-foreground">
                          {item.recipient}
                        </span>
                      )}

                      <Badge
                        variant={
                          item.status === "sent"
                            ? "default"
                            : item.status === "failed"
                            ? "destructive"
                            : item.status === "sending"
                            ? "warning"
                            : "secondary"
                        }
                      >
                        {item.status === "sending" && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                      </Badge>

                      {item.repeat !== "none" && (
                        <Badge variant="outline" className="text-[11px]">
                          <Repeat className="h-3 w-3" />
                          {item.repeat}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-start gap-3">
                      {item.imagePath && (
                        <img
                          src={apiUrl(item.imagePath)}
                          alt={item.imageName || "Attached image"}
                          className="h-12 w-12 shrink-0 rounded-lg border border-border object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        {item.imagePath && (
                          <Badge variant="outline" className="mb-1 text-[10px]">
                            <ImagePlus className="h-3 w-3 text-emerald-600" />
                            Image attached
                          </Badge>
                        )}
                        <p className="line-clamp-2 text-sm text-slate-600">
                          {item.message || (item.imagePath ? "(Image without caption)" : "")}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {item.status === "sent" && item.sentAt
                          ? `Sent ${formatReadableTime(item.sentAt)}`
                          : `Scheduled ${formatReadableTime(item.scheduledAt)}`}
                      </span>
                      {item.error && (
                        <span className="text-red-600">Error: {item.error}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {item.status === "scheduled" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!isConnected}
                        onClick={() => handleSendNow(item.id)}
                        title={
                          isConnected ? "Send immediately" : "Connect WhatsApp first"
                        }
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send Now
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteMessage(item.id)}
                      className="text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete message"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );

  return (
    <div className="flex min-h-screen w-full text-foreground">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-border bg-white/95 backdrop-blur-xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.55)]">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-slate-900">
                PulseWA
              </span>
              <p className="text-[11px] text-muted-foreground">WhatsApp Studio</p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 px-3 py-5">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectNav(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? "bg-emerald-50 text-emerald-700 shadow-2xs ring-1 ring-emerald-200/80"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${
                      active ? "text-emerald-600" : "text-slate-400"
                    }`}
                  />
                  {item.label}
                </span>

                {item.badge !== undefined && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {item.badge}
                  </span>
                )}
                {item.dot && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      item.dot === "green"
                        ? "bg-emerald-500 shadow-[0_0_8px_#10b981]"
                        : "bg-amber-400"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom Session Widget & Account */}
        <div className="space-y-3 border-t border-border/70 p-4">
          <div className="rounded-2xl border border-border bg-slate-50/90 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Session
              </span>
              <Badge
                variant={isConnected ? "default" : "warning"}
                className="px-2 py-0 text-[10px]"
              >
                {isConnected ? "Online" : "Scan QR"}
              </Badge>
            </div>
            <p className="mt-2 truncate text-xs font-semibold text-slate-900">
              {isConnected && waState.device
                ? waState.device.name
                : "No device linked yet"}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {isConnected && waState.device
                ? waState.device.phone
                : "Link your WhatsApp to send"}
            </p>
            <Button
              size="sm"
              variant={isConnected ? "outline" : "default"}
              className="mt-3 w-full text-xs"
              onClick={() => selectNav("devices")}
            >
              {isConnected ? "Manage Device" : "Open QR Scanner"}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            </div>
            <Button
              size="icon"
              variant="ghost"
              onClick={handleSignOut}
              title="Sign out of PulseWA"
              className="h-8 w-8 shrink-0 text-slate-500 hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Center + Right Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-border/70 bg-white/80 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-xl border border-border bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="font-display text-lg font-bold tracking-tight text-slate-900">
                  {pageMeta[activeNav].title}
                </h1>
                <p className="hidden text-xs text-muted-foreground sm:block">
                  {pageMeta[activeNav].subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Badge
                variant={
                  isConnected
                    ? "default"
                    : waState.status === "qr"
                    ? "warning"
                    : "secondary"
                }
                className="px-3 py-1 text-xs"
              >
                {isConnected ? (
                  <>
                    <Wifi className="h-3.5 w-3.5" />
                    Connected
                  </>
                ) : waState.status === "qr" ? (
                  <>
                    <QrCode className="h-3.5 w-3.5" />
                    Scan QR to Link
                  </>
                ) : waState.status === "connecting" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    Disconnected
                  </>
                )}
              </Badge>

              {activeNav !== "compose" && (
                <Button
                  size="sm"
                  className="hidden sm:inline-flex"
                  onClick={() => selectNav("compose")}
                >
                  <CalendarPlus className="h-4 w-4" />
                  New Schedule
                </Button>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace + Right Context Sidebar */}
        <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8 xl:flex-row">
          {/* Main Column */}
          <main className="min-w-0 flex-1 space-y-6">
            {/* KPI Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Device Status
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-slate-900">
                      {isConnected ? "Linked & Ready" : "Awaiting Scan"}
                    </p>
                  </div>
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      isConnected
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-amber-50 text-amber-600"
                    }`}
                  >
                    <Smartphone className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Scheduled Queue
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-slate-900">
                      {stats.scheduled}
                    </p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <Clock className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Delivered Messages
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-slate-900">
                      {stats.sent}
                    </p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {activeNav === "overview" && (
              <>
                {composerCard}
                {queueCard}
              </>
            )}

            {activeNav === "compose" && composerCard}
            {activeNav === "queue" && queueCard}
            {activeNav === "devices" && (
              <div className="max-w-lg">{devicePanel}</div>
            )}
          </main>

          {/* Right Context Sidebar */}
          {activeNav !== "devices" && (
            <aside className="w-full shrink-0 space-y-6 xl:w-[360px]">
              {devicePanel}
              {livePreviewPanel}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
