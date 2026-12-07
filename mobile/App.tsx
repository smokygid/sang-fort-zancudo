import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { api, AdminPersonnelRequest, ChatMessage, NewsItem, PersonnelDirectoryItem, PersonnelRequest, Profile, ServiceSchedule } from "./src/api";

const GOLD = "#D2AE58";
const BG = "#07111D";
const PANEL = "#101E2D";
const MUTED = "#91A0B2";
const TOKEN_KEY = "sang.mobile.session.v1";
const APP_VERSION = "1.1.0";
const UPDATE_MANIFEST_URL = "https://sang-mobile-api.pages.dev/app-version.json";

type UpdateManifest = {
  version: string;
  downloadUrl: string;
  releaseNotes?: string;
  forceUpdate?: boolean;
};

function isNewerVersion(latest: string, current: string): boolean {
  const a = latest.split(".").map(part => Number.parseInt(part, 10) || 0);
  const b = current.split(".").map(part => Number.parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const left = a[i] || 0;
    const right = b[i] || 0;
    if (left !== right) return left > right;
  }
  return false;
}

type Tab = "Головна" | "Новини" | "Квиток" | "Графік" | "Особовий склад" | "Документи" | "Рапорти" | "Чат" | "Профіль" | "Командування";

const DOCUMENTS = [
  { code: "REF-001", category: "ЗАГАЛЬНЕ", title: "Загальні положення SANG", description: "Призначення Національної гвардії, основні принципи служби та загальна структура.", url: "https://sang-fort-zancudo.pages.dev/about.html" },
  { code: "REF-002", category: "СТРУКТУРА", title: "Положення підрозділів", description: "Напрями діяльності, спеціалізація та призначення підрозділів Fort Zancudo.", url: "https://sang-fort-zancudo.pages.dev/units.html" },
  { code: "REF-003", category: "КАДРИ", title: "Кадрова система та звання", description: "Ієрархія військових звань, порядок підпорядкування та кар’єрне зростання.", url: "https://sang-fort-zancudo.pages.dev/ranks.html" },
  { code: "REF-004", category: "НАВЧАННЯ", title: "Програма КМБ / БЗВП", description: "Етапи базової військової підготовки, навчальна програма та вимоги.", url: "https://sang-fort-zancudo.pages.dev/kmb.html" },
  { code: "REF-005", category: "НАБІР", title: "Порядок вступу до SANG", description: "Вимоги до кандидатів, необхідні умови та послідовність проходження відбору.", url: "https://sang-fort-zancudo.pages.dev/recruitment.html" },
  { code: "REF-006", category: "СЛУЖБА", title: "Організація служби", description: "Службовий цикл, тижнева підготовка, заходи та порядок інформування.", url: "https://sang-fort-zancudo.pages.dev/schedule.html" },
];

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [requests, setRequests] = useState<PersonnelRequest[]>([]);
  const [adminRequests, setAdminRequests] = useState<AdminPersonnelRequest[]>([]);
  const [schedule, setSchedule] = useState<ServiceSchedule>({ canManage: false, shifts: [] });
  const [personnel, setPersonnel] = useState<PersonnelDirectoryItem[]>([]);
  const [personnelUnits, setPersonnelUnits] = useState<string[]>([]);
  const [personnelLoading, setPersonnelLoading] = useState(false);
  const [personnelSearch, setPersonnelSearch] = useState("");
  const [personnelUnit, setPersonnelUnit] = useState("");
  const [selectedPersonnel, setSelectedPersonnel] = useState<PersonnelDirectoryItem | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [shiftTitle, setShiftTitle] = useState("");
  const [shiftUnit, setShiftUnit] = useState("");
  const [shiftDate, setShiftDate] = useState("");
  const [shiftStart, setShiftStart] = useState("08:00");
  const [shiftEnd, setShiftEnd] = useState("20:00");
  const [shiftNotes, setShiftNotes] = useState("");
  const [assignmentNumbers, setAssignmentNumbers] = useState<Record<number, string>>({});
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminNotes, setAdminNotes] = useState<Record<number, string>>({});
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestType, setRequestType] = useState<PersonnelRequest["type"]>("leave");
  const [requestSubject, setRequestSubject] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [requestDate, setRequestDate] = useState("");
  const [requestSending, setRequestSending] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("Головна");
  const [serviceId, setServiceId] = useState("");
  const [password, setPassword] = useState("");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [booting, setBooting] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadAccount = useCallback(async (sessionToken: string) => {
    const [account, publications] = await Promise.all([
      api.profile(sessionToken),
      api.news(),
    ]);
    setProfile(account);
    setNews(publications);
  }, []);

  const signOut = useCallback(async () => {
    const current = token;
    try {
      if (current) await api.logout(current);
    } catch {
      // The local credential is still cleared if the network is unavailable.
    } finally {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setToken(null);
      setProfile(null);
      setRequests([]);
      setPassword("");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMustChangePassword(false);
      setActiveTab("Головна");
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch(`${UPDATE_MANIFEST_URL}?v=${Date.now()}`, { headers: { Accept: "application/json" }, cache: "no-store" });
        if (!response.ok) return;
        const update = await response.json() as UpdateManifest;
        if (!active || !update?.version || !update.downloadUrl || !isNewerVersion(update.version, APP_VERSION)) return;
        if (!/^https:\/\//i.test(update.downloadUrl)) return;
        const openUpdate = () => { void Linking.openURL(update.downloadUrl); };
        const message = `Доступна версія ${update.version}.

${update.releaseNotes || "Покращення та виправлення роботи SANG Mobile."}`;
        if (update.forceUpdate) {
          Alert.alert("ОБОВ’ЯЗКОВЕ ОНОВЛЕННЯ", message, [{ text: "ОНОВИТИ", onPress: openUpdate }], { cancelable: false });
        } else {
          Alert.alert("ДОСТУПНЕ ОНОВЛЕННЯ", message, [
            { text: "ПІЗНІШЕ", style: "cancel" },
            { text: "ОНОВИТИ", onPress: openUpdate },
          ]);
        }
      } catch {
        // Update checks are optional and must never block sign-in or app startup.
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!saved) return;
        const account = await api.profile(saved);
        const publications = await api.news();
        if (mounted) {
          setToken(saved);
          setMustChangePassword(account.mustChangePassword === true);
          setProfile(account);
          setNews(publications);
        }
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const handleLogin = async () => {
    const normalizedId = serviceId.trim().toUpperCase();
    if (!normalizedId || !password) {
      setError("Введіть військовий номер і пароль.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api.login(normalizedId, password);
      await SecureStore.setItemAsync(TOKEN_KEY, result.sessionToken);
      setToken(result.sessionToken);
      setPassword("");
      if (result.mustChangePassword) {
        setMustChangePassword(true);
        setCurrentPassword(password);
        return;
      }
      await loadAccount(result.sessionToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося увійти. Спробуйте ще раз.");
    } finally {
      setBusy(false);
    }
  };

  const submitPasswordChange = async () => {
    if (!token) return;
    if (newPassword !== confirmPassword) {
      setError("Підтвердження нового пароля не збігається.");
      return;
    }
    if (newPassword.length < 12 || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError("Пароль має містити щонайменше 12 символів, великі й малі літери та цифри.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.changePassword(token, currentPassword, newPassword);
      setMustChangePassword(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await loadAccount(token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося змінити пароль.");
    } finally {
      setBusy(false);
    }
  };

  const loadChat = useCallback(async (sessionToken: string, showLoader = false) => {
    if (showLoader) setChatLoading(true);
    try {
      const messages = await api.chat(sessionToken);
      setChatMessages(messages);
    } catch (e) {
      if (showLoader) Alert.alert("Чат недоступний", e instanceof Error ? e.message : "Спробуйте пізніше.");
    } finally {
      if (showLoader) setChatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "Чат" || !token) return;
    void loadChat(token, chatMessages.length === 0);
    const timer = setInterval(() => { void loadChat(token); }, 7000);
    return () => clearInterval(timer);
  }, [activeTab, token, loadChat]);

  const loadRequests = useCallback(async (sessionToken: string, showLoader = false) => {
    if (showLoader) setRequestsLoading(true);
    try {
      const items = await api.requests(sessionToken);
      setRequests(items);
    } catch (e) {
      if (showLoader) Alert.alert("Рапорти недоступні", e instanceof Error ? e.message : "Спробуйте пізніше.");
    } finally {
      if (showLoader) setRequestsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "Рапорти" || !token) return;
    void loadRequests(token, true);
  }, [activeTab, token, loadRequests]);

  const loadAdminRequests = useCallback(async (sessionToken: string, showLoader = false) => {
    if (showLoader) setAdminLoading(true);
    try {
      setAdminRequests(await api.adminRequests(sessionToken));
    } catch (e) {
      if (showLoader) Alert.alert("Кабінет командування", e instanceof Error ? e.message : "Не вдалося завантажити рапорти.");
    } finally {
      if (showLoader) setAdminLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "Командування" || !token || String(profile?.serviceNumber || "").trim().toUpperCase() !== "SA-FZ-260001") return;
    void loadAdminRequests(token, true);
  }, [activeTab, token, profile?.serviceNumber, loadAdminRequests]);

  const loadPersonnel = useCallback(async (sessionToken: string, search = "", unit = "", showLoader = false) => {
    if (showLoader) setPersonnelLoading(true);
    try {
      const result = await api.personnelDirectory(sessionToken, search, unit);
      setPersonnel(result.personnel);
      setPersonnelUnits(result.units);
    } catch (e) {
      Alert.alert("Особовий склад", e instanceof Error ? e.message : "Не вдалося завантажити особовий склад.");
    } finally {
      if (showLoader) setPersonnelLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "Особовий склад" || !token) return;
    const timer = setTimeout(() => {
      void loadPersonnel(token, personnelSearch, personnelUnit, personnel.length === 0);
    }, 300);
    return () => clearTimeout(timer);
  }, [activeTab, token, personnelSearch, personnelUnit, personnel.length, loadPersonnel]);

  const loadSchedule = useCallback(async (sessionToken: string, showLoader = false) => {
    if (showLoader) setScheduleLoading(true);
    try {
      setSchedule(await api.serviceSchedule(sessionToken));
    } catch (e) {
      if (showLoader) Alert.alert("Графік служби", e instanceof Error ? e.message : "Не вдалося завантажити графік.");
    } finally {
      if (showLoader) setScheduleLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "Графік" || !token) return;
    void loadSchedule(token, true);
  }, [activeTab, token, loadSchedule]);

  const createShift = async () => {
    if (!token || scheduleSaving) return;
    if (shiftTitle.trim().length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(shiftDate) ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(shiftStart) ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(shiftEnd) || shiftStart === shiftEnd) {
      Alert.alert("Перевірте дані", "Вкажіть назву, дату у форматі РРРР-ММ-ДД та коректний час початку й завершення.");
      return;
    }
    setScheduleSaving(true);
    try {
      await api.createServiceShift(token, {
        title: shiftTitle.trim(), unit: shiftUnit.trim(), shiftDate,
        startTime: shiftStart, endTime: shiftEnd, notes: shiftNotes.trim(),
      });
      setShiftTitle("");
      setShiftUnit("");
      setShiftDate("");
      setShiftNotes("");
      await loadSchedule(token);
      Alert.alert("Графік оновлено", "Зміну успішно додано.");
    } catch (e) {
      Alert.alert("Не вдалося створити зміну", e instanceof Error ? e.message : "Спробуйте ще раз.");
    } finally {
      setScheduleSaving(false);
    }
  };

  const assignShift = async (shiftId: number) => {
    if (!token || scheduleSaving) return;
    const serviceNumber = (assignmentNumbers[shiftId] || "").trim().toUpperCase();
    if (!serviceNumber) {
      Alert.alert("Вкажіть військовий номер", "Введіть номер військовослужбовця для призначення на зміну.");
      return;
    }
    setScheduleSaving(true);
    try {
      await api.assignServiceShift(token, shiftId, serviceNumber);
      setAssignmentNumbers(current => ({ ...current, [shiftId]: "" }));
      await loadSchedule(token);
      Alert.alert("Призначення збережено", "Військовослужбовця додано до зміни.");
    } catch (e) {
      Alert.alert("Не вдалося призначити", e instanceof Error ? e.message : "Спробуйте ще раз.");
    } finally {
      setScheduleSaving(false);
    }
  };

  const updateShiftAttendance = async (shiftId: number, action: "in" | "out") => {
    if (!token || scheduleSaving) return;
    setScheduleSaving(true);
    try {
      if (action === "in") await api.checkInServiceShift(token, shiftId);
      else await api.checkOutServiceShift(token, shiftId);
      await loadSchedule(token);
      Alert.alert("Відмітку збережено", action === "in" ? "Заступлення на службу зафіксовано." : "Завершення служби зафіксовано.");
    } catch (e) {
      Alert.alert("Не вдалося зберегти відмітку", e instanceof Error ? e.message : "Спробуйте ще раз.");
    } finally {
      setScheduleSaving(false);
    }
  };

  const reviewPersonnelRequest = async (item: AdminPersonnelRequest, status: "approved" | "rejected") => {
    if (!token || reviewingId !== null) return;
    setReviewingId(item.id);
    try {
      await api.reviewRequest(token, item.id, status, adminNotes[item.id] || "");
      setAdminRequests(current => current.map(row => row.id === item.id ? { ...row, status, reviewNote: adminNotes[item.id] || null } : row));
      Alert.alert("Рішення збережено", status === "approved" ? "Рапорт схвалено." : "Рапорт відхилено.");
    } catch (e) {
      Alert.alert("Не вдалося зберегти", e instanceof Error ? e.message : "Спробуйте ще раз.");
    } finally {
      setReviewingId(null);
    }
  };

  const submitPersonnelRequest = async () => {
    if (!token || requestSending) return;
    const subject = requestSubject.trim();
    const message = requestMessage.trim();
    const desiredDate = requestDate.trim();
    if (subject.length < 3) {
      Alert.alert("Перевірте тему", "Вкажіть тему щонайменше з 3 символів.");
      return;
    }
    if (message.length < 10) {
      Alert.alert("Перевірте текст", "Текст рапорту має містити щонайменше 10 символів.");
      return;
    }
    if (desiredDate && !/^\d{4}-\d{2}-\d{2}$/.test(desiredDate)) {
      Alert.alert("Некоректна дата", "Вкажіть дату у форматі РРРР-ММ-ДД або залиште поле порожнім.");
      return;
    }
    setRequestSending(true);
    try {
      const saved = await api.submitRequest(token, {
        type: requestType,
        subject,
        message,
        ...(desiredDate ? { desiredDate } : {}),
      });
      setRequests(current => [saved, ...current.filter(item => item.id !== saved.id)]);
      setRequestSubject("");
      setRequestMessage("");
      setRequestDate("");
      Alert.alert("Рапорт відправлено", "Звернення зареєстровано та передано на розгляд командуванню.");
    } catch (e) {
      Alert.alert("Не вдалося відправити", e instanceof Error ? e.message : "Спробуйте ще раз.");
    } finally {
      setRequestSending(false);
    }
  };

  const sendChat = async () => {
    const message = chatDraft.trim();
    if (!token || !message || chatSending) return;
    if (message.length > 1000) {
      Alert.alert("Занадто довге повідомлення", "Максимальна довжина — 1000 символів.");
      return;
    }
    setChatSending(true);
    try {
      const sent = await api.sendChatMessage(token, message);
      setChatMessages(current => [...current.filter(item => item.id !== sent.id), sent].slice(-100));
      setChatDraft("");
    } catch (e) {
      Alert.alert("Не вдалося надіслати", e instanceof Error ? e.message : "Спробуйте ще раз.");
    } finally {
      setChatSending(false);
    }
  };

  const refresh = async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      await loadAccount(token);
    } catch (e) {
      Alert.alert("Помилка оновлення", e instanceof Error ? e.message : "Спробуйте пізніше.");
    } finally {
      setRefreshing(false);
    }
  };

  if (booting) {
    return <SafeAreaView style={styles.center}><ActivityIndicator color={GOLD} size="large" /><Text style={styles.loadingText}>ПЕРЕВІРКА СЕСІЇ SANG</Text></SafeAreaView>;
  }

  if (mustChangePassword) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" />
        <KeyboardAvoidingView style={styles.loginWrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>S</Text></View>
          <Text style={styles.loginTitle}>ЗМІНА ПАРОЛЯ</Text>
          <Text style={styles.loginSubtitle}>ПЕРШИЙ ВХІД · ОБОВ’ЯЗКОВА ПРОЦЕДУРА</Text>
          <View style={styles.loginCard}>
            <Text style={styles.sectionTitle}>Створіть особистий пароль</Text>
            <Text style={styles.loginHint}>Мінімум 12 символів, великі й малі літери та цифри. Після зміни пароля інші активні сесії буде завершено.</Text>
            <Text style={styles.fieldLabel}>ПОТОЧНИЙ ПАРОЛЬ</Text>
            <TextInput value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry editable={!busy} style={styles.input} placeholder="Тимчасовий пароль" placeholderTextColor="#65768A" />
            <Text style={styles.fieldLabel}>НОВИЙ ПАРОЛЬ</Text>
            <TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry editable={!busy} style={styles.input} placeholder="Новий пароль" placeholderTextColor="#65768A" />
            <Text style={styles.fieldLabel}>ПОВТОРІТЬ НОВИЙ ПАРОЛЬ</Text>
            <TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry editable={!busy} style={styles.input} placeholder="Підтвердження пароля" placeholderTextColor="#65768A" onSubmitEditing={submitPasswordChange} />
            {!!error && <Text style={styles.error}>{error}</Text>}
            <TouchableOpacity style={[styles.primaryButton, busy && styles.disabled]} onPress={submitPasswordChange} disabled={busy}>
              {busy ? <ActivityIndicator color={BG} /> : <Text style={styles.primaryButtonText}>ЗБЕРЕГТИ НОВИЙ ПАРОЛЬ</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={signOut} style={{ padding: 14, alignItems: "center" }}><Text style={styles.logoutText}>ВИЙТИ З ОБЛІКОВОГО ЗАПИСУ</Text></TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }


  if (!token || !profile) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" />
        <KeyboardAvoidingView style={styles.loginWrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>S</Text></View>
          <Text style={styles.loginTitle}>SANG <Text style={styles.gold}>MOBILE</Text></Text>
          <Text style={styles.loginSubtitle}>SAN ANDREAS NATIONAL GUARD · FORT ZANCUDO</Text>
          <View style={styles.loginCard}>
            <Text style={styles.sectionKicker}>ЗАХИЩЕНИЙ ДОСТУП</Text>
            <Text style={styles.sectionTitle}>Вхід до системи</Text>
            <Text style={styles.fieldLabel}>ВІЙСЬКОВИЙ НОМЕР</Text>
            <TextInput
              value={serviceId}
              onChangeText={setServiceId}
              placeholder="SA-FZ-260012"
              placeholderTextColor="#65768A"
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!busy}
              style={styles.input}
              returnKeyType="next"
            />
            <Text style={styles.fieldLabel}>ПАРОЛЬ</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Введіть пароль"
              placeholderTextColor="#65768A"
              secureTextEntry
              editable={!busy}
              style={styles.input}
              onSubmitEditing={handleLogin}
              returnKeyType="go"
            />
            {!!error && <Text style={styles.error}>{error}</Text>}
            <TouchableOpacity style={[styles.primaryButton, busy && styles.disabled]} onPress={handleLogin} disabled={busy}>
              {busy ? <ActivityIndicator color={BG} /> : <Text style={styles.primaryButtonText}>УВІЙТИ ДО КАБІНЕТУ</Text>}
            </TouchableOpacity>
            <Text style={styles.loginHint}>Використовуйте ті самі облікові дані, що й на порталі SANG.</Text>
          </View>
          <Text style={styles.disclaimer}>ОФІЦІЙНИЙ МОБІЛЬНИЙ КАБІНЕТ SANG</Text>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }


  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={GOLD} />}
      >
        <View style={styles.header}>
          {activeTab !== "Головна" && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Повернутися на головну"
              style={styles.backButton}
              onPress={() => setActiveTab("Головна")}
            >
              <Text style={styles.backButtonText}>‹</Text>
            </TouchableOpacity>
          )}
          <View style={styles.brandMarkSmall}><Text style={styles.brandMarkText}>S</Text></View>
          <View style={styles.brand}>
            <Text style={styles.brandTitle}>SANG <Text style={styles.gold}>MOBILE</Text></Text>
            <Text style={styles.brandSubtitle}>SAN ANDREAS NATIONAL GUARD</Text>
          </View>
          <View style={styles.online}><View style={styles.statusDot} /><Text style={styles.onlineText}>ONLINE</Text></View>
        </View>

        {activeTab === "Головна" && <>
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>FORT ZANCUDO · OFFICIAL PORTAL</Text>
            <Text style={styles.heroTitle}>СЛУЖБА. ЧЕСТЬ. ВІДДАНІСТЬ.</Text>
            <Text style={styles.heroCopy}>Вітаємо, {profile.fullName || profile.serviceNumber}.</Text>
            <View style={styles.statusRow}><View style={styles.statusDot} /><Text style={styles.statusText}>ВИ АВТОРИЗОВАНІ В СИСТЕМІ</Text></View>
            <View style={styles.heroLine} />
            <View style={styles.heroFooter}>
              <View><Text style={styles.statValue}>24/7</Text><Text style={styles.statLabel}>ГОТОВНІСТЬ</Text></View>
              <View style={styles.statDivider} />
              <View><Text style={styles.statValue}>FZ</Text><Text style={styles.statLabel}>FORT ZANCUDO</Text></View>
              <View style={styles.statDivider} />
              <View><Text style={styles.statValue}>SANG</Text><Text style={styles.statLabel}>NATIONAL GUARD</Text></View>
            </View>
          </View>
          <SectionHeading kicker="PERSONAL CENTER" title="Швидкий доступ" />
          <View style={styles.grid}>
            {[
              ["▣", "Мій квиток", "Електронне посвідчення", "Квиток" as Tab],
              ["▤", "Новини", "Повідомлення командування", "Новини" as Tab],
              ["♙", "Мій профіль", "Особисті дані та служба", "Профіль" as Tab],
              ["▧", "Рапорти", "Подати звернення та стежити за статусом", "Рапорти" as Tab],
              ["◷", "Графік служби", "Чергові зміни та патрулі", "Графік" as Tab],
              ["♙", "Особовий склад", "Пошук військовослужбовців і командування", "Особовий склад" as Tab],
              ["§", "Документи", "Статутні матеріали та порядок служби", "Документи" as Tab],
            ].map(([icon, title, subtitle, tab]) => (
              <TouchableOpacity key={title} style={styles.shortcut} onPress={() => setActiveTab(tab as Tab)}>
                <Text style={styles.shortcutIcon}>{icon}</Text><Text style={styles.shortcutTitle}>{title}</Text><Text style={styles.shortcutSubtitle}>{subtitle}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <SectionHeading kicker="COMMAND INFORMATION" title="Останні новини" />
          {news.slice(0, 3).map(item => <NewsCard key={item.id} item={item} />)}
          {news.length === 0 && <EmptyState text="Поки що немає опублікованих новин." />}
        </>}

        {activeTab === "Новини" && <>
          <SectionHeading kicker="COMMAND INFORMATION" title="Новини SANG" />
          {news.map(item => <NewsCard key={item.id} item={item} />)}
          {news.length === 0 && <EmptyState text="Поки що немає опублікованих новин." />}
        </>}

        {activeTab === "Квиток" && <>
          <SectionHeading kicker="DIGITAL MILITARY ID" title="Електронний військовий квиток" />
          <View style={styles.idCard}>
            <Text style={styles.idEyebrow}>SAN ANDREAS NATIONAL GUARD</Text>
            <Text style={styles.idHeading}>MILITARY IDENTIFICATION</Text>
            <View style={styles.idDivider} />
            <Text style={styles.idLabel}>ВІЙСЬКОВОСЛУЖБОВЕЦЬ</Text>
            <Text style={styles.idName}>{profile.fullName || "Ім'я не вказано"}</Text>
            <View style={styles.idRow}><View style={styles.idCell}><Text style={styles.idLabel}>ВІЙСЬКОВИЙ №</Text><Text style={styles.idValue}>{profile.serviceNumber}</Text></View><View style={styles.idCell}><Text style={styles.idLabel}>ЗВАННЯ</Text><Text style={styles.idValue}>{profile.rank || "Не вказано"}</Text></View></View>
            <View style={styles.idRow}><View style={styles.idCell}><Text style={styles.idLabel}>ПІДРОЗДІЛ</Text><Text style={styles.idValue}>{profile.unit || "Не вказано"}</Text></View><View style={styles.idCell}><Text style={styles.idLabel}>MOS</Text><Text style={styles.idValue}>{profile.mos || "—"}</Text></View></View>
            <View style={styles.idDivider} />
            <Text style={styles.idFoot}>FORT ZANCUDO · SAN ANDREAS</Text>
            <Text style={styles.idNote}>Цифровий перегляд посвідчення. QR-перевірку буде додано окремим етапом.</Text>
          </View>
        </>}

        {activeTab === "Графік" && <>
          <SectionHeading kicker="DUTY & PATROL ROSTER" title="Графік служби" />
          <Text style={styles.requestHint}>Розклад чергувань і патрулів, склад змін та особисті відмітки про заступлення і завершення служби.</Text>
          <View style={styles.grid}>
            <View style={styles.shortcut}><Text style={styles.shortcutIcon}>◷</Text><Text style={styles.shortcutTitle}>{schedule.shifts.filter(item => item.shiftDate === new Date().toISOString().slice(0, 10)).length}</Text><Text style={styles.shortcutSubtitle}>Змін сьогодні</Text></View>
            <View style={styles.shortcut}><Text style={styles.shortcutIcon}>▦</Text><Text style={styles.shortcutTitle}>{schedule.shifts.filter(item => item.shiftDate >= new Date().toISOString().slice(0, 10)).length}</Text><Text style={styles.shortcutSubtitle}>Заплановано найближчим часом</Text></View>
          </View>
          {schedule.canManage && <>
            <SectionHeading kicker="COMMAND SCHEDULING" title="Створити зміну" />
            <View style={styles.requestForm}>
              <Text style={styles.requestLabel}>НАЗВА ЧЕРГУВАННЯ / ПАТРУЛЯ</Text>
              <TextInput value={shiftTitle} onChangeText={setShiftTitle} placeholder="Наприклад: Денне патрулювання" placeholderTextColor="#65768A" maxLength={120} style={styles.requestInput} />
              <Text style={styles.requestLabel}>ПІДРОЗДІЛ</Text>
              <TextInput value={shiftUnit} onChangeText={setShiftUnit} placeholder="Назва підрозділу (необов’язково)" placeholderTextColor="#65768A" maxLength={100} style={styles.requestInput} />
              <Text style={styles.requestLabel}>ДАТА · РРРР-ММ-ДД</Text>
              <TextInput value={shiftDate} onChangeText={setShiftDate} placeholder="2026-12-08" placeholderTextColor="#65768A" maxLength={10} style={styles.requestInput} />
              <View style={styles.idRow}>
                <View style={styles.idCell}>
                  <Text style={styles.requestLabel}>ПОЧАТОК</Text>
                  <TextInput value={shiftStart} onChangeText={setShiftStart} placeholder="08:00" placeholderTextColor="#65768A" maxLength={5} style={styles.requestInput} />
                </View>
                <View style={styles.idCell}>
                  <Text style={styles.requestLabel}>ЗАВЕРШЕННЯ</Text>
                  <TextInput value={shiftEnd} onChangeText={setShiftEnd} placeholder="20:00" placeholderTextColor="#65768A" maxLength={5} style={styles.requestInput} />
                </View>
              </View>
              <Text style={styles.requestLabel}>ДОДАТКОВА ІНФОРМАЦІЯ</Text>
              <TextInput value={shiftNotes} onChangeText={setShiftNotes} placeholder="Місце збору, завдання та примітки…" placeholderTextColor="#65768A" multiline maxLength={1000} style={[styles.requestInput, styles.requestTextarea]} />
              <TouchableOpacity style={[styles.requestSubmit, scheduleSaving && styles.disabled]} onPress={createShift} disabled={scheduleSaving}>
                {scheduleSaving ? <ActivityIndicator color={BG} /> : <Text style={styles.requestSubmitText}>ДОДАТИ ДО ГРАФІКА</Text>}
              </TouchableOpacity>
            </View>
          </>}
          <View style={styles.requestHistoryHeader}>
            <Text style={styles.requestHistoryTitle}>Заплановані зміни</Text>
            <TouchableOpacity onPress={() => token && void loadSchedule(token, true)}><Text style={styles.requestRefresh}>ОНОВИТИ</Text></TouchableOpacity>
          </View>
          {scheduleLoading && schedule.shifts.length === 0 ? <ActivityIndicator color={GOLD} style={{ marginVertical: 20 }} /> : null}
          {!scheduleLoading && schedule.shifts.length === 0 ? <EmptyState text="Змін поки немає. Графік буде доступний після публікації командуванням." /> : null}
          {schedule.shifts.map(item => {
            const ownAssignment = item.assignments.find(assignment => assignment.isMine);
            return <View key={item.id} style={styles.requestCard}>
              <View style={styles.requestCardTop}>
                <Text style={styles.requestCardType}>ЗМІНА №{item.id}</Text>
                <Text style={styles.requestStatus}>{item.assignments.length} призначено</Text>
              </View>
              <Text style={styles.requestCardSubject}>{item.title}</Text>
              <Text style={styles.requestCardDate}>{item.shiftDate.split("-").reverse().join(".")} · {item.startTime}–{item.endTime}{item.unit ? " · " + item.unit : ""}</Text>
              {!!item.notes && <Text style={styles.requestCardMessage}>{item.notes}</Text>}
              <Text style={styles.requestLabel}>ОСОБОВИЙ СКЛАД</Text>
              {item.assignments.length === 0 ? <Text style={styles.requestCardDate}>Поки нікого не призначено</Text> : item.assignments.map(assignment => (
                <View key={assignment.id} style={{ paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: "#26394C" }}>
                  <Text style={styles.requestCardSubject}>{assignment.fullName}</Text>
                  <Text style={styles.requestCardDate}>{assignment.rank || "Без звання"} · {assignment.serviceNumber} · {assignment.status === "scheduled" ? "Заплановано" : assignment.status === "on_duty" ? "На службі" : "Завершено"}</Text>
                  {!!assignment.checkedInAt && <Text style={styles.requestCardDate}>Заступив: {assignment.checkedInAt}</Text>}
                  {!!assignment.checkedOutAt && <Text style={styles.requestCardDate}>Завершив: {assignment.checkedOutAt}</Text>}
                </View>
              ))}
              {ownAssignment?.status === "scheduled" && <TouchableOpacity style={styles.requestSubmit} onPress={() => void updateShiftAttendance(item.id, "in")} disabled={scheduleSaving}><Text style={styles.requestSubmitText}>ВІДМІТИТИ ЗАСТУПЛЕННЯ</Text></TouchableOpacity>}
              {ownAssignment?.status === "on_duty" && <TouchableOpacity style={styles.requestSubmit} onPress={() => void updateShiftAttendance(item.id, "out")} disabled={scheduleSaving}><Text style={styles.requestSubmitText}>ЗАВЕРШИТИ СЛУЖБУ</Text></TouchableOpacity>}
              {ownAssignment?.status === "completed" && <Text style={[styles.requestStatus, styles.requestApproved, { marginTop: 12 }]}>ЗМІНУ ЗАВЕРШЕНО</Text>}
              {schedule.canManage && <View style={{ marginTop: 14 }}>
                <Text style={styles.requestLabel}>ПРИЗНАЧИТИ ВІЙСЬКОВОСЛУЖБОВЦЯ</Text>
                <TextInput value={assignmentNumbers[item.id] || ""} onChangeText={value => setAssignmentNumbers(current => ({ ...current, [item.id]: value }))} placeholder="SA-FZ-260012" placeholderTextColor="#65768A" autoCapitalize="characters" maxLength={32} style={styles.requestInput} />
                <TouchableOpacity style={[styles.commandButton, scheduleSaving && styles.disabled]} onPress={() => void assignShift(item.id)} disabled={scheduleSaving}><Text style={styles.commandButtonText}>ДОДАТИ ДО ЗМІНИ</Text></TouchableOpacity>
              </View>}
            </View>;
          })}
        </>}

        {activeTab === "Особовий склад" && <>
          {selectedPersonnel ? <>
            <TouchableOpacity onPress={() => setSelectedPersonnel(null)} style={{ marginBottom: 18 }}>
              <Text style={{ color: GOLD, fontSize: 10, fontWeight: "800", letterSpacing: 1 }}>‹ ПОВЕРНУТИСЯ ДО СПИСКУ</Text>
            </TouchableOpacity>
            <SectionHeading kicker="PERSONNEL RECORD" title="Профіль військовослужбовця" />
            <View style={styles.profileCard}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(selectedPersonnel.fullName || "S").slice(0, 1).toUpperCase()}</Text></View>
              <Text style={styles.profileName}>{selectedPersonnel.fullName}</Text>
              <Text style={styles.profileRank}>{selectedPersonnel.rank || "Звання не вказано"}</Text>
              <View style={styles.profileDivider} />
              <ProfileLine label="Військовий номер" value={selectedPersonnel.serviceNumber} />
              <ProfileLine label="Підрозділ" value={selectedPersonnel.unit || "Не вказано"} />
              <ProfileLine label="Статус служби" value={selectedPersonnel.serviceStatus || "Не вказано"} />
              <ProfileLine label="Системна роль" value={selectedPersonnel.roleLabel} />
            </View>
          </> : <>
            <SectionHeading kicker="SANG PERSONNEL REGISTRY" title="Особовий склад" />
            <Text style={styles.requestHint}>Довідник активного особового складу SANG. Знайдіть військовослужбовця за ім’ям, військовим номером, званням або підрозділом.</Text>
            <TextInput
              value={personnelSearch}
              onChangeText={setPersonnelSearch}
              placeholder="Пошук за ім’ям або номером…"
              placeholderTextColor="#65768A"
              autoCapitalize="none"
              style={styles.requestInput}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12, marginBottom: 14 }}>
              {["", ...personnelUnits].map(item => (
                <TouchableOpacity key={item || "all-units"} onPress={() => setPersonnelUnit(item)} style={{ borderWidth: 1, borderColor: personnelUnit === item ? GOLD : "#30445A", backgroundColor: personnelUnit === item ? "#2A261B" : PANEL, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ color: personnelUnit === item ? GOLD : MUTED, fontSize: 9, fontWeight: "700" }}>{item || "УСІ ПІДРОЗДІЛИ"}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={{ color: MUTED, fontSize: 9, letterSpacing: 1, marginBottom: 10 }}>ЗНАЙДЕНО: {personnel.length}</Text>
            {personnelLoading && personnel.length === 0 ? <ActivityIndicator color={GOLD} style={{ marginVertical: 24 }} /> : null}
            {personnel.map(item => (
              <TouchableOpacity key={item.serviceNumber} style={styles.documentCard} onPress={() => setSelectedPersonnel(item)} accessibilityRole="button">
                <View style={styles.documentTop}>
                  <Text style={styles.documentCode}>{item.serviceNumber}</Text>
                  <Text style={styles.documentCategory}>{item.unit || "БЕЗ ПІДРОЗДІЛУ"}</Text>
                </View>
                <Text style={styles.documentTitle}>{item.fullName}</Text>
                <Text style={styles.documentDescription}>{item.rank || "Звання не вказано"}</Text>
                {!!item.serviceStatus && <Text style={styles.documentDescription}>Статус: {item.serviceStatus}</Text>}
                <Text style={styles.documentOpen}>ПЕРЕГЛЯНУТИ ПРОФІЛЬ ›</Text>
              </TouchableOpacity>
            ))}
            {!personnelLoading && personnel.length === 0 && <EmptyState text="За вашим запитом нікого не знайдено." />}
          </>}
        </>}

        {activeTab === "Документи" && <>
          <SectionHeading kicker="DOCUMENT CONTROL" title="Документи SANG" />
          <Text style={styles.requestHint}>Єдиний реєстр офіційних матеріалів Fort Zancudo. Оберіть потрібний розділ, щоб переглянути актуальну інформацію на порталі SANG.</Text>
          {DOCUMENTS.map(item => (
            <TouchableOpacity
              key={item.code}
              style={styles.documentCard}
              accessibilityRole="button"
              accessibilityLabel={`Відкрити: ${item.title}`}
              onPress={() => { void Linking.openURL(item.url).catch(() => Alert.alert("Не вдалося відкрити", "Перевірте підключення до інтернету та спробуйте ще раз.")); }}
            >
              <View style={styles.documentTop}>
                <Text style={styles.documentCode}>{item.code}</Text>
                <Text style={styles.documentCategory}>{item.category}</Text>
              </View>
              <Text style={styles.documentTitle}>{item.title}</Text>
              <Text style={styles.documentDescription}>{item.description}</Text>
              <Text style={styles.documentOpen}>ПЕРЕГЛЯНУТИ МАТЕРІАЛ ↗</Text>
            </TouchableOpacity>
          ))}
          <Text style={styles.documentFootnote}>Матеріали відкриваються на офіційному сайті SANG. Реєстр синхронізовано з розділом «Документи» вебпорталу.</Text>
        </>}

        {activeTab === "Чат" && <>
          <SectionHeading kicker="PERSONNEL COMMUNICATION" title="Загальний чат" />
          <Text style={styles.chatHint}>Спілкування військовослужбовців SANG. Повідомлення бачать усі авторизовані користувачі.</Text>
          {chatLoading && chatMessages.length === 0 ? <ActivityIndicator color={GOLD} style={{ marginVertical: 24 }} /> : null}
          {chatMessages.map(item => (
            <View key={item.id} style={styles.chatMessage}>
              <View style={styles.chatMessageTop}>
                <Text style={styles.chatAuthor}>{item.authorName}</Text>
                <Text style={styles.chatTime}>{new Date(item.createdAt).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</Text>
              </View>
              {!!item.rank && <Text style={styles.chatRank}>{item.rank}</Text>}
              <Text style={styles.chatText}>{item.message}</Text>
            </View>
          ))}
          {!chatLoading && chatMessages.length === 0 && <EmptyState text="У чаті поки немає повідомлень. Будьте першим, хто почне розмову." />}
          <View style={styles.chatComposer}>
            <TextInput
              value={chatDraft}
              onChangeText={setChatDraft}
              placeholder="Напишіть повідомлення…"
              placeholderTextColor="#65768A"
              multiline
              maxLength={1000}
              editable={!chatSending}
              style={styles.chatInput}
            />
            <TouchableOpacity style={[styles.chatSend, (!chatDraft.trim() || chatSending) && styles.disabled]} onPress={sendChat} disabled={!chatDraft.trim() || chatSending}>
              {chatSending ? <ActivityIndicator color={BG} size="small" /> : <Text style={styles.chatSendText}>➤</Text>}
            </TouchableOpacity>
          </View>
          <Text style={styles.chatCounter}>{chatDraft.length}/1000 · Оновлення автоматично кожні 7 секунд</Text>
        </>}

        {activeTab === "Рапорти" && <>
          <SectionHeading kicker="PERSONNEL SERVICES" title="Рапорти та заяви" />
          {String(profile.serviceNumber || "").trim().toUpperCase() === "SA-FZ-260001" && <TouchableOpacity style={styles.commandButton} onPress={() => setActiveTab("Командування")}>
            <Text style={styles.commandButtonText}>КАБІНЕТ КОМАНДУВАННЯ · РОЗГЛЯД РАПОРТІВ</Text>
          </TouchableOpacity>}
          <Text style={styles.requestHint}>Створіть службове звернення та відстежуйте його статус у цій історії. Керівництво може переглядати та опрацьовувати рапорти безпосередньо в цьому розділі.</Text>
          <View style={styles.requestForm}>
            <Text style={styles.requestLabel}>ТИП ЗВЕРНЕННЯ</Text>
            <View style={styles.requestTypes}>
              {([
                ["leave", "Відпустка"],
                ["transfer", "Переведення"],
                ["promotion", "Підвищення"],
                ["dismissal", "Звільнення"],
                ["other", "Інше"],
              ] as [PersonnelRequest["type"], string][]).map(([value, label]) => (
                <TouchableOpacity key={value} style={[styles.requestType, requestType === value && styles.requestTypeActive]} onPress={() => setRequestType(value)}>
                  <Text style={[styles.requestTypeText, requestType === value && styles.requestTypeTextActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.requestLabel}>ТЕМА</Text>
            <TextInput value={requestSubject} onChangeText={setRequestSubject} placeholder="Наприклад: Рапорт на щорічну відпустку" placeholderTextColor="#65768A" maxLength={120} style={styles.requestInput} />
            <Text style={styles.requestLabel}>БАЖАНА ДАТА (НЕОБОВ’ЯЗКОВО)</Text>
            <TextInput value={requestDate} onChangeText={setRequestDate} placeholder="РРРР-ММ-ДД" placeholderTextColor="#65768A" maxLength={10} style={styles.requestInput} />
            <Text style={styles.requestLabel}>ТЕКСТ РАПОРТУ</Text>
            <TextInput value={requestMessage} onChangeText={setRequestMessage} placeholder="Опишіть ваше звернення детальніше…" placeholderTextColor="#65768A" multiline maxLength={3000} textAlignVertical="top" style={[styles.requestInput, styles.requestTextarea]} />
            <Text style={styles.requestCounter}>{requestMessage.length}/3000 символів</Text>
            <TouchableOpacity style={[styles.requestSubmit, requestSending && styles.disabled]} onPress={submitPersonnelRequest} disabled={requestSending}>
              {requestSending ? <ActivityIndicator color={BG} /> : <Text style={styles.requestSubmitText}>ВІДПРАВИТИ РАПОРТ</Text>}
            </TouchableOpacity>
          </View>
          <View style={styles.requestHistoryHeader}>
            <Text style={styles.requestHistoryTitle}>Мої звернення</Text>
            <TouchableOpacity onPress={() => token && void loadRequests(token, true)}><Text style={styles.requestRefresh}>ОНОВИТИ</Text></TouchableOpacity>
          </View>
          {requestsLoading && requests.length === 0 ? <ActivityIndicator color={GOLD} style={{ marginVertical: 20 }} /> : null}
          {!requestsLoading && requests.length === 0 ? <EmptyState text="Ви ще не надсилали рапортів." /> : null}
          {requests.map(item => (
            <View key={item.id} style={styles.requestCard}>
              <View style={styles.requestCardTop}>
                <Text style={styles.requestCardType}>{requestTypeLabel(item.type)}</Text>
                <Text style={[styles.requestStatus, item.status === "approved" ? styles.requestApproved : item.status === "rejected" ? styles.requestRejected : styles.requestPending]}>{requestStatusLabel(item.status)}</Text>
              </View>
              <Text style={styles.requestCardSubject}>{item.subject}</Text>
              <Text style={styles.requestCardDate}>№{item.id} · {item.createdAt}{item.desiredDate ? " · Бажана дата: " + item.desiredDate : ""}</Text>
              <Text style={styles.requestCardMessage}>{item.message}</Text>
              {!!item.reviewNote && <View style={styles.requestReview}><Text style={styles.requestReviewLabel}>ВІДПОВІДЬ КОМАНДУВАННЯ</Text><Text style={styles.requestCardMessage}>{item.reviewNote}</Text></View>}
            </View>
          ))}
        </>}


        {activeTab === "Командування" && profile?.serviceNumber === "SA-FZ-260001" && <>
          <SectionHeading kicker="COMMAND CENTER" title="Розгляд рапортів" />
          <Text style={styles.requestHint}>Службові звернення всіх військовослужбовців. Рішення доступне лише уповноваженому обліковому запису.</Text>
          <View style={styles.requestHistoryHeader}>
            <Text style={styles.requestHistoryTitle}>Вхідні звернення ({adminRequests.filter(item => item.status === "pending").length} очікують)</Text>
            <TouchableOpacity onPress={() => token && void loadAdminRequests(token, true)}><Text style={styles.requestRefresh}>ОНОВИТИ</Text></TouchableOpacity>
          </View>
          {adminLoading && adminRequests.length === 0 ? <ActivityIndicator color={GOLD} style={{ marginVertical: 20 }} /> : null}
          {!adminLoading && adminRequests.length === 0 ? <EmptyState text="Наразі звернень немає." /> : null}
          {adminRequests.map(item => <View key={item.id} style={styles.requestCard}>
            <View style={styles.requestCardTop}>
              <Text style={styles.requestCardType}>№{item.id} · {requestTypeLabel(item.type)}</Text>
              <Text style={[styles.requestStatus, item.status === "approved" ? styles.requestApproved : item.status === "rejected" ? styles.requestRejected : styles.requestPending]}>{requestStatusLabel(item.status)}</Text>
            </View>
            <Text style={styles.requestCardSubject}>{item.subject}</Text>
            <Text style={styles.requestCardDate}>{item.fullName} · {item.serviceNumber}</Text>
            <Text style={styles.requestCardDate}>{item.rank || "Без звання"} · {item.unit || "Підрозділ не вказано"} · {item.createdAt}</Text>
            {!!item.desiredDate && <Text style={styles.requestCardDate}>Бажана дата: {item.desiredDate}</Text>}
            <Text style={styles.requestCardMessage}>{item.message}</Text>
            {!!item.reviewNote && <View style={styles.requestReview}><Text style={styles.requestReviewLabel}>КОМЕНТАР ДО РІШЕННЯ</Text><Text style={styles.requestCardMessage}>{item.reviewNote}</Text></View>}
            {item.status === "pending" && <>
              <Text style={styles.requestLabel}>КОМЕНТАР (НЕОБОВ’ЯЗКОВО)</Text>
              <TextInput value={adminNotes[item.id] || ""} onChangeText={value => setAdminNotes(current => ({ ...current, [item.id]: value }))} placeholder="Додайте пояснення до рішення…" placeholderTextColor="#65768A" multiline maxLength={1000} style={styles.requestInput} />
              <View style={styles.adminActions}>
                <TouchableOpacity style={[styles.adminApprove, reviewingId === item.id && styles.disabled]} disabled={reviewingId !== null} onPress={() => void reviewPersonnelRequest(item, "approved")}>
                  <Text style={styles.adminActionText}>{reviewingId === item.id ? "ЗБЕРЕЖЕННЯ…" : "СХВАЛИТИ"}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.adminReject, reviewingId === item.id && styles.disabled]} disabled={reviewingId !== null} onPress={() => void reviewPersonnelRequest(item, "rejected")}>
                  <Text style={styles.adminActionText}>ВІДХИЛИТИ</Text>
                </TouchableOpacity>
              </View>
            </>}
          </View>)}
        </>}

        {activeTab === "Профіль" && <>
          <SectionHeading kicker="PERSONNEL PROFILE" title="Мій профіль" />
          <View style={styles.profileCard}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(profile.fullName || "S").slice(0, 1).toUpperCase()}</Text></View>
            <Text style={styles.profileName}>{profile.fullName || "Ім'я не вказано"}</Text>
            <Text style={styles.profileRank}>{profile.rank || "Військовослужбовець SANG"}</Text>
            <View style={styles.profileDivider} />
            <ProfileLine label="Військовий номер" value={profile.serviceNumber} />
            <ProfileLine label="Підрозділ" value={profile.unit || "Не вказано"} />
            <ProfileLine label="MOS" value={profile.mos || "—"} />
            <ProfileLine label="Статус служби" value={profile.serviceStatus || "Не вказано"} />
            <ProfileLine label="Останнє оновлення" value={profile.updatedAt || "—"} />
          </View>
          {profile.serviceNumber === "SA-FZ-260001" && <TouchableOpacity style={styles.commandButton} onPress={() => setActiveTab("Командування")}>
            <Text style={styles.commandButtonText}>КАБІНЕТ КОМАНДУВАННЯ · РОЗГЛЯД РАПОРТІВ</Text>
          </TouchableOpacity>}
          <TouchableOpacity style={styles.logoutButton} onPress={() => Alert.alert("Вийти з акаунта?", "Поточну мобільну сесію буде завершено.", [{text:"Скасувати",style:"cancel"},{text:"Вийти",style:"destructive",onPress:signOut}])}>
            <Text style={styles.logoutText}>ЗАВЕРШИТИ СЕСІЮ</Text>
          </TouchableOpacity>
        </>}
        <Text style={styles.disclaimer}>SANG MOBILE · ЗАХИЩЕНИЙ МОБІЛЬНИЙ КАБІНЕТ</Text>
      </ScrollView>

      <View style={styles.tabBar}>
        {(["Головна", "Новини", "Квиток", "Графік", "Документи", "Рапорти", "Чат", "Профіль"] as Tab[]).map((tab, index) => (
          <TouchableOpacity key={tab} style={styles.tab} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabIcon, activeTab === tab && styles.tabActive]}>{["⌂", "▤", "▣", "◷", "§", "▧", "✉", "♙"][index]}</Text>
            <Text style={[styles.tabLabel, activeTab === tab && styles.tabActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

function requestTypeLabel(type: PersonnelRequest["type"]): string {
  return ({ leave: "Відпустка", transfer: "Переведення", promotion: "Підвищення", dismissal: "Звільнення", other: "Інше звернення" })[type];
}
function requestStatusLabel(status: PersonnelRequest["status"]): string {
  return ({ pending: "На розгляді", approved: "Схвалено", rejected: "Відхилено" })[status];
}

function SectionHeading({ kicker, title }: { kicker: string; title: string }) {
  return <View style={styles.sectionHeading}><View><Text style={styles.sectionKicker}>{kicker}</Text><Text style={styles.sectionTitle}>{title}</Text></View></View>;
}
function NewsCard({ item }: { item: NewsItem }) {
  return <View style={styles.newsCard}><View style={styles.newsTop}><Text style={styles.newsDate}>{item.news_date || item.published_at || ""}</Text><Text style={styles.newsTag}>{item.category || "SANG"}</Text></View><Text style={styles.newsTitle}>{item.title}</Text>{!!item.excerpt && <Text style={styles.newsExcerpt}>{item.excerpt}</Text>}</View>;
}
function EmptyState({ text }: { text: string }) {
  return <View style={styles.empty}><Text style={styles.emptyText}>{text}</Text></View>;
}
function ProfileLine({ label, value }: { label: string; value: string }) {
  return <View style={styles.profileLine}><Text style={styles.profileLabel}>{label}</Text><Text style={styles.profileValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG, paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 0) : 0 },
  center: { flex: 1, backgroundColor: BG, alignItems: "center", justifyContent: "center" },
  loadingText: { color: MUTED, fontSize: 9, letterSpacing: 1.5, marginTop: 14 },
  loginWrap: { flex: 1, justifyContent: "center", padding: 24 },
  brandMark: { width: 58, height: 58, borderWidth: 1, borderColor: GOLD, borderRadius: 17, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 18 },
  brandMarkText: { color: GOLD, fontSize: 29, fontWeight: "900" },
  loginTitle: { color: "#F3F5F7", fontSize: 25, fontWeight: "900", letterSpacing: 2, textAlign: "center" },
  gold: { color: GOLD },
  loginSubtitle: { color: MUTED, fontSize: 8, letterSpacing: 1.2, textAlign: "center", marginTop: 8, marginBottom: 32 },
  loginCard: { backgroundColor: PANEL, borderRadius: 18, borderWidth: 1, borderColor: "#26394C", padding: 20 },
  sectionKicker: { color: GOLD, fontSize: 8, letterSpacing: 1.4, fontWeight: "700", marginBottom: 6 },
  sectionTitle: { color: "#F1F4F7", fontSize: 19, fontWeight: "800", marginBottom: 18 },
  fieldLabel: { color: "#AAB6C4", fontSize: 9, letterSpacing: 1, fontWeight: "700", marginTop: 14, marginBottom: 7 },
  input: { color: "#F1F4F7", backgroundColor: "#091522", borderWidth: 1, borderColor: "#30445A", borderRadius: 10, paddingHorizontal: 13, paddingVertical: 13, fontSize: 14 },
  error: { color: "#F19A9A", fontSize: 11, lineHeight: 17, marginTop: 12 },
  primaryButton: { backgroundColor: GOLD, minHeight: 48, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 20 },
  disabled: { opacity: 0.65 },
  primaryButtonText: { color: BG, fontSize: 10, letterSpacing: 1.1, fontWeight: "900" },
  loginHint: { color: MUTED, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 16 },
  content: { paddingHorizontal: 14, paddingTop: 5, paddingBottom: 100 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  backButton: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, borderColor: "#40536A", alignItems: "center", justifyContent: "center", marginRight: 9, backgroundColor: "#101E2D" },
  backButtonText: { color: GOLD, fontSize: 30, lineHeight: 32, marginTop: -4 },
  brandMarkSmall: { width: 34, height: 34, borderWidth: 1, borderColor: GOLD, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 11 },
  brand: { flex: 1 },
  brandTitle: { color: "#F3F5F7", fontSize: 16, fontWeight: "900", letterSpacing: 1.4 },
  brandSubtitle: { color: MUTED, fontSize: 7, letterSpacing: 1.1, marginTop: 3 },
  online: { flexDirection: "row", alignItems: "center", backgroundColor: "#142A28", borderRadius: 20, paddingHorizontal: 9, paddingVertical: 7 },
  onlineText: { color: "#8BCDA4", fontSize: 8, fontWeight: "800", letterSpacing: 0.7 },
  hero: { backgroundColor: PANEL, borderRadius: 15, borderWidth: 1, borderColor: "#26394C", padding: 14, marginBottom: 18 },
  eyebrow: { color: GOLD, fontSize: 8, letterSpacing: 1.2, fontWeight: "700", marginBottom: 9 },
  heroTitle: { color: "#F4F6F8", fontSize: 19, lineHeight: 24, fontWeight: "900" },
  heroCopy: { color: "#AAB6C4", fontSize: 12, lineHeight: 19, marginTop: 9 },
  statusRow: { flexDirection: "row", alignItems: "center", marginTop: 11 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#69C58A", marginRight: 8 },
  statusText: { color: "#B8C8D7", fontSize: 8, letterSpacing: 1, fontWeight: "700" },
  heroLine: { height: 1, backgroundColor: "#2B3D50", marginTop: 13, marginBottom: 11 },
  heroFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statValue: { color: GOLD, fontSize: 17, fontWeight: "900" },
  statLabel: { color: MUTED, fontSize: 7, letterSpacing: 0.7, marginTop: 4 },
  statDivider: { width: 1, height: 30, backgroundColor: "#2B3D50" },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 9, marginTop: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginBottom: 15 },
  shortcut: { width: "48.2%", minHeight: 92, padding: 10, borderRadius: 14, backgroundColor: PANEL, borderWidth: 1, borderColor: "#203247", marginBottom: 10 },
  shortcutIcon: { color: GOLD, fontSize: 21, marginBottom: 9 },
  shortcutTitle: { color: "#F1F4F7", fontSize: 12, fontWeight: "800" },
  shortcutSubtitle: { color: MUTED, fontSize: 9, marginTop: 5, lineHeight: 14 },
  newsCard: { padding: 15, borderRadius: 14, backgroundColor: PANEL, borderWidth: 1, borderColor: "#203247", marginBottom: 10 },
  newsTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  newsDate: { color: MUTED, fontSize: 9 },
  newsTag: { color: GOLD, fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  newsTitle: { color: "#F1F4F7", fontSize: 13, fontWeight: "800", lineHeight: 19 },
  newsExcerpt: { color: MUTED, fontSize: 11, lineHeight: 17, marginTop: 7 },
  empty: { padding: 18, backgroundColor: PANEL, borderRadius: 14, borderWidth: 1, borderColor: "#203247" },
  emptyText: { color: MUTED, fontSize: 11, lineHeight: 18 },
  idCard: { backgroundColor: "#142437", borderRadius: 18, borderWidth: 1, borderColor: GOLD, padding: 19 },
  idEyebrow: { color: GOLD, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  idHeading: { color: "#D9E0E8", fontSize: 8, letterSpacing: 1.3, marginTop: 5 },
  idDivider: { height: 1, backgroundColor: "#526173", marginVertical: 17 },
  idLabel: { color: "#9EADBC", fontSize: 8, letterSpacing: 1, marginBottom: 6 },
  idName: { color: "#F4F6F8", fontSize: 21, fontWeight: "900", marginBottom: 17 },
  idRow: { flexDirection: "row", marginBottom: 15 },
  idCell: { flex: 1 },
  idValue: { color: "#F4F6F8", fontSize: 12, fontWeight: "700" },
  idFoot: { color: GOLD, fontSize: 9, letterSpacing: 1, fontWeight: "800" },
  idNote: { color: MUTED, fontSize: 9, lineHeight: 14, marginTop: 12 },
  profileCard: { backgroundColor: PANEL, borderRadius: 14, borderWidth: 1, borderColor: "#26394C", padding: 13 },
  avatar: { width: 46, height: 46, borderRadius: 18, backgroundColor: "#26394C", borderWidth: 1, borderColor: GOLD, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 12 },
  avatarText: { color: GOLD, fontSize: 24, fontWeight: "900" },
  profileName: { color: "#F4F6F8", textAlign: "center", fontSize: 18, fontWeight: "900" },
  profileRank: { color: GOLD, textAlign: "center", fontSize: 11, marginTop: 5 },
  profileDivider: { height: 1, backgroundColor: "#2B3D50", marginVertical: 11 },
  profileLine: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: "#24364A" },
  profileLabel: { color: MUTED, fontSize: 10, flex: 1 },
  profileValue: { color: "#E6EBF0", fontSize: 10, fontWeight: "700", flex: 1, textAlign: "right" },
  logoutButton: { borderWidth: 1, borderColor: "#8D4B4B", borderRadius: 11, padding: 15, alignItems: "center", marginTop: 15 },
  logoutText: { color: "#E49A9A", fontSize: 9, letterSpacing: 1, fontWeight: "900" },
  disclaimer: { color: "#647487", textAlign: "center", fontSize: 7, letterSpacing: 1.1, marginTop: 20 },
  mainScroll: { flex: 1 },
  tabBar: { position: "absolute", left: 0, right: 0, bottom: Platform.OS === "android" ? 28 : 0, zIndex: 100, elevation: 20, flexDirection: "row", height: 72, backgroundColor: "#0B1724", borderTopWidth: 2, borderTopColor: GOLD, paddingTop: 8, paddingBottom: Platform.OS === "android" ? 6 : 5 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center" },
  tabIcon: { color: MUTED, fontSize: 19, marginBottom: 3 },
  tabLabel: { color: MUTED, fontSize: 8 },
  tabActive: { color: GOLD },
  requestHint: { color: MUTED, fontSize: 10, lineHeight: 16, marginBottom: 12 },
  documentCard: { backgroundColor: PANEL, borderWidth: 1, borderColor: "#26394C", borderRadius: 14, padding: 13, marginBottom: 10 },
  documentTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  documentCode: { color: GOLD, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  documentCategory: { color: "#9EADBC", fontSize: 7, fontWeight: "800", letterSpacing: 0.8, backgroundColor: "#1B2B3D", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  documentTitle: { color: "#F1F4F7", fontSize: 13, fontWeight: "800", lineHeight: 19 },
  documentDescription: { color: MUTED, fontSize: 10, lineHeight: 16, marginTop: 6 },
  documentOpen: { color: GOLD, fontSize: 8, fontWeight: "900", letterSpacing: 0.8, marginTop: 13 },
  documentFootnote: { color: "#718195", fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 5, marginBottom: 8 },
  requestForm: { backgroundColor: PANEL, borderWidth: 1, borderColor: "#26394C", borderRadius: 15, padding: 13, marginBottom: 18 },
  requestLabel: { color: "#AAB6C4", fontSize: 8, letterSpacing: 1, fontWeight: "800", marginTop: 12, marginBottom: 7 },
  requestTypes: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  requestType: { borderWidth: 1, borderColor: "#35495F", borderRadius: 9, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: "#091522" },
  requestTypeActive: { borderColor: GOLD, backgroundColor: "#2B2A22" },
  requestTypeText: { color: MUTED, fontSize: 9, fontWeight: "700" },
  requestTypeTextActive: { color: GOLD },
  requestInput: { color: "#F1F4F7", backgroundColor: "#091522", borderWidth: 1, borderColor: "#30445A", borderRadius: 10, paddingHorizontal: 11, paddingVertical: 11, fontSize: 11 },
  requestTextarea: { minHeight: 112, maxHeight: 180 },
  requestCounter: { color: MUTED, fontSize: 8, textAlign: "right", marginTop: 5 },
  requestSubmit: { backgroundColor: GOLD, minHeight: 46, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 14 },
  requestSubmitText: { color: BG, fontSize: 9, letterSpacing: 1, fontWeight: "900" },
  requestHistoryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  requestHistoryTitle: { color: "#F1F4F7", fontSize: 15, fontWeight: "800" },
  requestRefresh: { color: GOLD, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  requestCard: { backgroundColor: PANEL, borderWidth: 1, borderColor: "#203247", borderRadius: 13, padding: 12, marginBottom: 9 },
  requestCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  requestCardType: { color: GOLD, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  requestStatus: { fontSize: 8, fontWeight: "800" },
  requestPending: { color: "#E7C878" },
  requestApproved: { color: "#83D4A0" },
  requestRejected: { color: "#E49A9A" },
  requestCardSubject: { color: "#F1F4F7", fontSize: 12, fontWeight: "800", lineHeight: 17 },
  requestCardDate: { color: MUTED, fontSize: 8, marginTop: 5 },
  requestCardMessage: { color: "#D3DCE5", fontSize: 10, lineHeight: 16, marginTop: 8 },
  requestReview: { borderTopWidth: 1, borderTopColor: "#30445A", marginTop: 10, paddingTop: 9 },
  requestReviewLabel: { color: GOLD, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  commandButton: { borderWidth: 1, borderColor: GOLD, borderRadius: 11, padding: 15, alignItems: "center", marginTop: 15, backgroundColor: "#28271F" },
  commandButtonText: { color: GOLD, fontSize: 9, letterSpacing: 0.8, fontWeight: "900", textAlign: "center" },
  adminActions: { flexDirection: "row", gap: 8, marginTop: 10 },
  adminApprove: { flex: 1, backgroundColor: "#244936", borderRadius: 9, padding: 12, alignItems: "center" },
  adminReject: { flex: 1, backgroundColor: "#542D35", borderRadius: 9, padding: 12, alignItems: "center" },
  adminActionText: { color: "#F1F4F7", fontSize: 9, fontWeight: "900", letterSpacing: 0.5 },
  chatHint: { color: MUTED, fontSize: 10, lineHeight: 16, marginBottom: 12 },
  chatMessage: { backgroundColor: PANEL, borderWidth: 1, borderColor: "#203247", borderRadius: 12, padding: 11, marginBottom: 8 },
  chatMessageTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  chatAuthor: { color: "#F1F4F7", fontSize: 11, fontWeight: "800", flex: 1 },
  chatTime: { color: MUTED, fontSize: 8, marginLeft: 8 },
  chatRank: { color: GOLD, fontSize: 9, marginTop: 3 },
  chatText: { color: "#E6EBF0", fontSize: 12, lineHeight: 18, marginTop: 7 },
  chatComposer: { flexDirection: "row", alignItems: "flex-end", marginTop: 8, backgroundColor: PANEL, borderRadius: 13, borderWidth: 1, borderColor: "#30445A", padding: 6 },
  chatInput: { flex: 1, color: "#F1F4F7", minHeight: 42, maxHeight: 110, paddingHorizontal: 8, paddingVertical: 9, fontSize: 12 },
  chatSend: { width: 40, height: 40, borderRadius: 11, backgroundColor: GOLD, alignItems: "center", justifyContent: "center", marginLeft: 6 },
  chatSendText: { color: BG, fontSize: 19, fontWeight: "900" },
  chatCounter: { color: MUTED, fontSize: 8, textAlign: "right", marginTop: 6 },
});
