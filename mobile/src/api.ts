const API_BASE = "https://sang-mobile-api.pages.dev";

export type Profile = {
  serviceNumber: string;
  mustChangePassword?: boolean;
  fullName: string;
  age?: number | null;
  contact?: string;
  rank: string;
  unit: string;
  mos: string;
  serviceStatus: string;
  serviceNote?: string;
  updatedAt?: string | null;
};

export type ChatMessage = {
  id: number;
  message: string;
  authorName: string;
  rank: string;
  createdAt: string;
};

export type PersonnelRequest = {
  id: number;
  type: "leave" | "transfer" | "promotion" | "dismissal" | "other";
  subject: string;
  message: string;
  desiredDate?: string | null;
  status: "pending" | "approved" | "rejected";
  reviewNote?: string | null;
  createdAt: string;
  updatedAt?: string;
  reviewedAt?: string | null;
};

export type AdminPersonnelRequest = PersonnelRequest & {
  serviceNumber: string;
  fullName: string;
  rank: string;
  unit: string;
};

export type ServiceShiftAssignment = {
  id: number;
  serviceNumber: string;
  fullName: string;
  rank: string;
  unit: string;
  status: "scheduled" | "on_duty" | "completed";
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  isMine: boolean;
};

export type ServiceShift = {
  id: number;
  title: string;
  unit: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  notes: string;
  createdAt: string;
  assignments: ServiceShiftAssignment[];
};

export type ServiceSchedule = {
  canManage: boolean;
  shifts: ServiceShift[];
};

export type PersonnelDirectoryItem = {
  serviceNumber: string;
  fullName: string;
  rank: string;
  unit: string;
  serviceStatus: string;
  accountRole: string;
  roleLabel: string;
  updatedAt?: string | null;
};

export type PersonnelDirectory = {
  personnel: PersonnelDirectoryItem[];
  units: string[];
  total: number;
};

export type NewsItem = {
  id: number;
  title: string;
  category?: string;
  news_date?: string;
  excerpt?: string;
  body?: string;
  image_url?: string;
  published_at?: string;
};

type LoginResponse = {
  success: true;
  sessionToken: string;
  mustChangePassword: boolean;
};

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(API_BASE + path, { ...init, headers });
  } catch {
    throw new Error("Немає з'єднання із сервером SANG. Перевірте інтернет.");
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof payload?.message === "string" ? payload.message : "Помилка запиту до SANG.";
    if (response.status === 401) throw new Error("Сесію завершено. Увійдіть повторно.");
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  async login(serviceId: string, password: string): Promise<LoginResponse> {
    const result = await request<LoginResponse>("/api/auth/login", undefined, {
      method: "POST",
      body: JSON.stringify({ serviceId, password, clientType: "mobile" }),
    });
    if (!result.sessionToken) throw new Error("Сервер не повернув токен мобільної сесії.");
    return result;
  },

  async profile(token: string): Promise<Profile> {
    const result = await request<{ success: true; profile: Profile }>("/api/profile", token);
    return result.profile;
  },

  async chat(token: string): Promise<ChatMessage[]> {
    const result = await request<{ success: true; messages: ChatMessage[] }>("/api/chat", token);
    return result.messages || [];
  },

  async sendChatMessage(token: string, message: string): Promise<ChatMessage> {
    const result = await request<{ success: true; message: ChatMessage }>("/api/chat", token, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
    return result.message;
  },

  async requests(token: string): Promise<PersonnelRequest[]> {
    const result = await request<{ success: true; requests: PersonnelRequest[] }>("/api/requests", token);
    return result.requests || [];
  },

  async adminRequests(token: string): Promise<AdminPersonnelRequest[]> {
    const result = await request<{ success: true; requests: AdminPersonnelRequest[] }>("/api/admin/requests", token);
    return result.requests || [];
  },

  async reviewRequest(token: string, id: number, status: "approved" | "rejected", reviewNote: string): Promise<void> {
    await request<{ success: true }>("/api/admin/requests", token, {
      method: "PATCH",
      body: JSON.stringify({ id, status, reviewNote }),
    });
  },

  async submitRequest(token: string, input: {
    type: PersonnelRequest["type"];
    subject: string;
    message: string;
    desiredDate?: string;
  }): Promise<PersonnelRequest> {
    const result = await request<{ success: true; request: PersonnelRequest }>("/api/requests", token, {
      method: "POST",
      body: JSON.stringify(input),
    });
    return result.request;
  },

  async serviceSchedule(token: string): Promise<ServiceSchedule> {
    const result = await request<{ success: true; canManage: boolean; shifts: ServiceShift[] }>("/api/service-schedule", token);
    return { canManage: result.canManage, shifts: result.shifts || [] };
  },

  async createServiceShift(token: string, input: {
    title: string;
    unit: string;
    shiftDate: string;
    startTime: string;
    endTime: string;
    notes: string;
  }): Promise<void> {
    await request<{ success: true; id: number }>("/api/service-schedule", token, {
      method: "POST",
      body: JSON.stringify({ action: "create-shift", ...input }),
    });
  },

  async assignServiceShift(token: string, shiftId: number, serviceNumber: string): Promise<void> {
    await request<{ success: true }>("/api/service-schedule", token, {
      method: "POST",
      body: JSON.stringify({ action: "assign", shiftId, serviceNumber }),
    });
  },

  async checkInServiceShift(token: string, shiftId: number): Promise<void> {
    await request<{ success: true }>("/api/service-schedule", token, {
      method: "POST",
      body: JSON.stringify({ action: "check-in", shiftId }),
    });
  },

  async checkOutServiceShift(token: string, shiftId: number): Promise<void> {
    await request<{ success: true }>("/api/service-schedule", token, {
      method: "POST",
      body: JSON.stringify({ action: "check-out", shiftId }),
    });
  },

  async personnelDirectory(token: string, search = "", unit = ""): Promise<PersonnelDirectory> {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (unit.trim()) params.set("unit", unit.trim());
    const suffix = params.toString() ? `?${params.toString()}` : "";
    const result = await request<{ success: true; personnel: PersonnelDirectoryItem[]; units: string[]; total: number }>(`/api/personnel${suffix}`, token);
    return { personnel: result.personnel || [], units: result.units || [], total: result.total || 0 };
  },

  async news(): Promise<NewsItem[]> {
    const result = await request<{ success: true; news: NewsItem[] }>("/api/news");
    return result.news || [];
  },

  async changePassword(token: string, currentPassword: string, newPassword: string): Promise<void> {
    await request<{ success: true }>("/api/auth/change-password", token, {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async logout(token: string): Promise<void> {
    await request<{ success: true }>("/api/auth/logout", token, { method: "POST" });
  },
};
