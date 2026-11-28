import { useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  User,
} from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiUrl } from "@/lib/api";
import type { AuthUser } from "@/types/whatsapp";

interface AuthPageProps {
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

export function AuthPage({ onAuthSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint =
        mode === "login" ? apiUrl("/api/auth/login") : apiUrl("/api/auth/signup");
      const body =
        mode === "login"
          ? { email: email.trim(), password }
          : { name: name.trim(), email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="grid w-full max-w-5xl grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
        {/* Left Feature Showcase */}
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_8px_20px_-4px_rgba(16,185,129,0.55)]">
              <CalendarClock className="h-6 w-6" />
            </div>
            <div>
              <span className="font-display text-2xl font-bold tracking-tight text-slate-900">
                PulseWA
              </span>
              <p className="text-xs font-medium text-emerald-700">
                Private WhatsApp Scheduler Studio
              </p>
            </div>
          </div>

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Your own isolated WhatsApp QR &amp; message scheduler.
          </h1>

          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
            Create your personal account to link your WhatsApp device, schedule text
            or image messages, and keep your QR session and message queue completely
            private from other users.
          </p>

          <div className="space-y-3 pt-2">
            {[
              {
                icon: QrCode,
                title: "Dedicated QR Session Per Account",
                desc: "Your linked WhatsApp QR works only inside your own account.",
              },
              {
                icon: ShieldCheck,
                title: "Isolated Message Queue",
                desc: "Every scheduled message, image, and history belongs strictly to you.",
              },
              {
                icon: CheckCircle2,
                title: "Auto Text + Image Delivery",
                desc: "Schedule once, daily, or weekly — dispatched automatically on time.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-border bg-white/80 p-3.5 shadow-2xs"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6">
          <Card className="mx-auto w-full max-w-md overflow-hidden">
            <CardHeader className="border-b border-border/70 bg-slate-50/70 pb-4">
              <CardTitle className="text-xl">
                {mode === "login" ? "Welcome back" : "Create your account"}
              </CardTitle>
              <CardDescription>
                {mode === "login"
                  ? "Sign in to access your linked WhatsApp device and queue."
                  : "Sign up to get your own private WhatsApp QR scanner."}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6">
              <Tabs
                value={mode}
                onValueChange={(v) => {
                  setMode(v as "login" | "signup");
                  setError(null);
                }}
              >
                <TabsList className="grid w-full grid-cols-2 bg-slate-100">
                  <TabsTrigger value="login">Sign In</TabsTrigger>
                  <TabsTrigger value="signup">Create Account</TabsTrigger>
                </TabsList>

                <TabsContent value={mode} className="mt-5">
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {mode === "signup" && (
                      <div className="space-y-2">
                        <Label htmlFor="auth-name">Full Name</Label>
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                          <Input
                            id="auth-name"
                            placeholder="Alex Johnson"
                            className="pl-10"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="auth-email">Email Address</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                        <Input
                          id="auth-email"
                          type="email"
                          placeholder="you@example.com"
                          className="pl-10"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="auth-password">Password</Label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                        <Input
                          id="auth-password"
                          type="password"
                          placeholder={
                            mode === "signup" ? "At least 6 characters" : "Enter your password"
                          }
                          className="pl-10"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <Button type="submit" className="w-full" disabled={loading}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {mode === "login" ? "Sign In" : "Create Account"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
