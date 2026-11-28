export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt?: string | null;
}

export type ConnectionStatus = "disconnected" | "connecting" | "qr" | "connected";

export interface ConnectedDevice {
  id: string;
  name: string;
  phone: string;
  platform: string;
  browser: string;
  connectedAt: string;
  status: string;
}

export interface WhatsAppState {
  status: ConnectionStatus;
  qr: string | null;
  device: ConnectedDevice | null;
  devices: ConnectedDevice[];
  lastError: string | null;
}

export interface WhatsAppContact {
  jid: string;
  name: string;
  phone: string;
  isGroup: boolean;
}

export type MessageStatus = "scheduled" | "sending" | "sent" | "failed";
export type RepeatOption = "none" | "daily" | "weekly";

export interface ScheduledMessage {
  id: string;
  recipient: string;
  recipientName?: string;
  message: string;
  imagePath?: string | null;
  imageName?: string | null;
  scheduledAt: string;
  sentAt?: string;
  repeat: RepeatOption;
  status: MessageStatus;
  error?: string | null;
  createdAt: string;
}
