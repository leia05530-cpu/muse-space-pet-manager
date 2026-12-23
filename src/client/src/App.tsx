import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  AlarmClock, BookHeart, CalendarDays, Check, ChevronRight, HeartPulse, Minus,
  Package, PawPrint, Pencil, Plus, Scale, ShoppingBasket, Syringe, Trash2, TriangleAlert, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Pet = State["pets"][number];
type Health = State["health"][number];
type Supply = State["supplies"][number];
type Diary = State["diary"][number];
type Tab = "home" | "health" | "supplies" | "diary";
type Sheet =
  | { type: "pet"; pet?: Pet }
  | { type: "health"; record?: Health }
  | { type: "supply"; supply?: Supply }
  | { type: "diary"; entry?: Diary }
  | null;

const SPECIES = [
  { name: "猫", emoji: "🐱" }, { name: "狗", emoji: "🐶" }, { name: "兔子", emoji: "🐰" },
  { name: "鸟", emoji: "🦜" }, { name: "鱼", emoji: "🐠" }, { name: "仓鼠", emoji: "🐹" },
  { name: "龟", emoji: "🐢" }, { name: "其他", emoji: "🐾" },
];
const COLORS = ["#0f766e", "#f2603e", "#d97706", "#7c5cbf", "#2563eb", "#db2777", "#65a30d", "#0891b2"];
const HEALTH_KINDS = ["疫苗", "驱虫", "就医", "体检", "洗护", "用药", "绝育", "其他"];
const HEALTH_PRESETS: { label: string; kind: string; title: string; interval: number }[] = [
  { label: "猫三联/犬五联 · 每年", kind: "疫苗", title: "年度疫苗", interval: 365 },
  { label: "狂犬疫苗 · 每年", kind: "疫苗", title: "狂犬疫苗", interval: 365 },
  { label: "体内驱虫 · 每3个月", kind: "驱虫", title: "体内驱虫", interval: 90 },
  { label: "体外驱虫 · 每月", kind: "驱虫", title: "体外驱虫", interval: 30 },
  { label: "年度体检", kind: "体检", title: "年度体检", interval: 365 },
  { label: "洗澡美容 · 每月", kind: "洗护", title: "洗澡美容", interval: 30 },
];
const SUPPLY_CATS = ["主粮", "零食", "猫砂/垫料", "用品", "药品", "玩具", "其他"];
const MOODS = ["开心", "平静", "粘人", "调皮", "没精神", "紧张"];
const APPETITES = ["很好", "正常", "偏少", "没吃"];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function daysUntil(date: string): number {
  const a = new Date(`${todayStr()}T00:00:00`).getTime();
  const b = new Date(`${date}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}
function fmtDate(date: string | null): string {
  if (!date) return "—";
  const [y = "", m = "", d = ""] = date.split("-");
  return `${y}年${Number(m)}月${Number(d)}日`;
}
function ageText(birth: string | null): string {
  if (!birth) return "";
  const days = -daysUntil(birth);
  if (days < 0) return "";
  if (days < 60) return `${days}天大`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `${months}个月大`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years}岁${rest}个月` : `${years}岁`;
}
function dueLabel(days: number): string {
  if (days < 0) return `已逾期 ${-days} 天`;
  if (days === 0) return "就是今天";
  if (days === 1) return "明天到期";
  return `${days} 天后到期`;
}
const numOrNull = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? null : Number(s));

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}), retry: 4, retryDelay: (n) => 600 * (n + 1) });
  const [tab, setTab] = useState<Tab>("home");
  const [petFilter, setPetFilter] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [confirm, setConfirm] = useState<{ label: string; run: () => void } | null>(null);
  const [notice, setNotice] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const mut = <T,>(fn: (v: T) => Promise<unknown>, okMsg?: string) => ({
    mutationFn: fn,
    onSuccess: () => { invalidate(); if (okMsg) setNotice(okMsg); },
    onError: (e: Error) => setNotice(`操作失败：${e.message}`),
  });
  const complete = useMutation(mut((id: number) => api.completeReminder({ id, today: todayStr() }), "已记录完成，下次日期已自动排好 ✓"));
  const adjust = useMutation(mut((v: { id: number; delta: number }) => api.adjustStock(v)));
  const delPet = useMutation(mut((id: number) => api.deletePet({ id }), "宠物档案已删除"));
  const delHealth = useMutation(mut((id: number) => api.deleteHealth({ id }), "记录已删除"));
  const delSupply = useMutation(mut((id: number) => api.deleteSupply({ id }), "用品已删除"));
  const delDiary = useMutation(mut((id: number) => api.deleteDiary({ id }), "日记已删除"));

  const data = state.data;
  const pets = data?.pets ?? [];
  const petById = useMemo(() => new Map(pets.map((p) => [p.id, p])), [pets]);
  const reminders = useMemo(
    () => (data?.health ?? []).filter((h) => h.nextDate).sort((a, b) => (a.nextDate ?? "").localeCompare(b.nextDate ?? "")),
    [data],
  );
  const overdue = reminders.filter((h) => daysUntil(h.nextDate ?? "") < 0);
  const soon = reminders.filter((h) => { const d = daysUntil(h.nextDate ?? ""); return d >= 0 && d <= 14; });
  const lowSupplies = (data?.supplies ?? []).filter((s) => supplyAlert(s) !== null);
  const yearCost = (data?.health ?? [])
    .filter((h) => h.date.startsWith(String(new Date().getFullYear())) && h.cost != null)
    .reduce((sum, h) => sum + (h.cost ?? 0), 0);

  const filteredHealth = (data?.health ?? []).filter((h) => petFilter === 0 || h.petId === petFilter);
  const filteredSupplies = (data?.supplies ?? []).filter((s) => petFilter === 0 || s.petId === petFilter || s.petId === null);
  const filteredDiary = (data?.diary ?? []).filter((d) => petFilter === 0 || d.petId === petFilter);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32">
        {/* Header */}
        <header className="flex items-end justify-between pt-5 pb-3">
          <div>
            <h1 className="font-display text-3xl leading-tight">宠物管家</h1>
            <p className="text-sm text-[var(--dim)]">{fmtDate(todayStr())} · 疫苗驱虫 · 就医 · 粮食 · 日记</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--on-accent)]" aria-hidden>
            <PawPrint size={26} />
          </div>
        </header>

        {notice && (
          <button type="button" onClick={() => setNotice("")} className="mb-3 w-full rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-left text-sm" aria-label="关闭提示">
            {notice}
          </button>
        )}

        {state.isPending && <p className="py-16 text-center text-[var(--dim)]">正在打开宠物档案…</p>}
        {state.error && (
          <div className="py-16 text-center">
            <p className="text-[var(--dim)]">加载失败，请重试。</p>
            <button type="button" onClick={() => state.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]">重新加载</button>
          </div>
        )}

        {data && pets.length === 0 && (
          <section className="mt-4 rounded-[28px] bg-[var(--surface)] p-6 text-center shadow-sm">
            <div className="text-6xl" aria-hidden>🐱🐶</div>
            <h2 className="font-display mt-4 text-2xl">先把毛孩子登记进来</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[var(--dim)]">
              建好档案后，疫苗、驱虫、就医到期会自动提醒；猫粮狗粮填上每日用量，还能估算够吃几天。
            </p>
            <button type="button" onClick={() => setSheet({ type: "pet" })}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--coral)] px-6 py-3 font-semibold text-white">
              <Plus size={18} /> 添加第一只宠物
            </button>
            <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-2 text-xs text-[var(--dim)]">
              <div className="rounded-2xl bg-[var(--surface2)] p-3"><Syringe className="mx-auto mb-1" size={18} />疫苗驱虫提醒</div>
              <div className="rounded-2xl bg-[var(--surface2)] p-3"><ShoppingBasket className="mx-auto mb-1" size={18} />粮食用量估算</div>
              <div className="rounded-2xl bg-[var(--surface2)] p-3"><BookHeart className="mx-auto mb-1" size={18} />体重心情日记</div>
            </div>
          </section>
        )}

        {data && pets.length > 0 && (
          <>
            {/* Pet filter chips */}
            <div className="flex flex-wrap items-center gap-2 py-2" role="group" aria-label="按宠物筛选">
              <Chip active={petFilter === 0} onClick={() => setPetFilter(0)} label="全部宠物" />
              {pets.map((p) => (
                <Chip key={p.id} active={petFilter === p.id} onClick={() => setPetFilter(p.id)} label={`${p.emoji} ${p.name}`} />
              ))}
              <button type="button" onClick={() => setSheet({ type: "pet" })} aria-label="添加宠物"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-[var(--accent)] text-[var(--accent)]">
                <Plus size={18} />
              </button>
            </div>

            {tab === "home" && (
              <>
                {/* Stats */}
                <section className="mt-2 grid grid-cols-4 gap-2" aria-label="概览">
                  <Stat value={String(pets.length)} label="只宠物" />
                  <Stat value={String(overdue.length)} label="已逾期" danger={overdue.length > 0} />
                  <Stat value={String(soon.length)} label="14天内到期" warn={soon.length > 0} />
                  <Stat value={yearCost > 0 ? `¥${Math.round(yearCost)}` : "¥0"} label="本年健康花费" />
                </section>

                {/* Reminders hero */}
                <section className="mt-5" aria-label="近期提醒">
                  <SectionTitle icon={<AlarmClock size={20} />} title="近期提醒" actionLabel="记一笔健康记录" onAction={() => setSheet({ type: "health" })} />
                  {reminders.length === 0 ? (
                    <Empty text="还没有带下次日期的记录。记一笔疫苗或驱虫，填上下次日期，到期前这里会提醒你。" />
                  ) : (
                    <ul className="space-y-2">
                      {reminders.slice(0, 6).map((h) => {
                        const pet = petById.get(h.petId);
                        const d = daysUntil(h.nextDate ?? "");
                        const tone = d < 0 ? "var(--coral)" : d <= 14 ? "var(--amber)" : "var(--accent)";
                        return (
                          <li key={h.id} className="flex items-center gap-3 rounded-3xl bg-[var(--surface)] p-3.5 shadow-sm">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-2xl" style={{ background: `${pet?.color ?? "#0f766e"}22` }} aria-hidden>{pet?.emoji ?? "🐾"}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold">{pet?.name} · {h.title}</p>
                              <p className="text-sm" style={{ color: tone }}>{dueLabel(d)} · {fmtDate(h.nextDate)}</p>
                            </div>
                            <button type="button" disabled={complete.isPending} onClick={() => complete.mutate(h.id)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-semibold text-[var(--on-accent)]">
                              <Check size={16} /> 已完成
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {reminders.length > 6 && (
                    <button type="button" onClick={() => setTab("health")} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)]">
                      查看全部 {reminders.length} 条提醒 <ChevronRight size={16} />
                    </button>
                  )}
                </section>

                {/* Low stock */}
                {lowSupplies.length > 0 && (
                  <section className="mt-6" aria-label="库存提醒">
                    <SectionTitle icon={<TriangleAlert size={20} />} title="库存提醒" actionLabel="去补货" onAction={() => setTab("supplies")} />
                    <ul className="space-y-2">
                      {lowSupplies.map((s) => (
                        <li key={s.id} className="flex items-center gap-3 rounded-3xl bg-[var(--surface)] p-3.5 shadow-sm">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface2)]" aria-hidden><Package size={20} /></span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">{s.name}</p>
                            <p className="text-sm text-[var(--amber)]">{supplyAlert(s)}</p>
                          </div>
                          <span className="shrink-0 text-sm text-[var(--dim)]">剩 {s.stockQty}{s.unit}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Pets */}
                <section className="mt-6" aria-label="我的宠物">
                  <SectionTitle icon={<PawPrint size={20} />} title="我的宠物" actionLabel="添加宠物" onAction={() => setSheet({ type: "pet" })} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    {pets.map((p) => {
                      const next = reminders.find((h) => h.petId === p.id);
                      return (
                        <article key={p.id} className="rounded-[26px] bg-[var(--surface)] p-4 shadow-sm">
                          <div className="flex items-start gap-3">
                            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] text-4xl" style={{ background: `${p.color}26` }} aria-hidden>{p.emoji}</span>
                            <div className="min-w-0 flex-1">
                              <h3 className="font-display truncate text-xl">{p.name}</h3>
                              <p className="text-sm text-[var(--dim)]">
                                {[p.species, p.breed, p.gender].filter(Boolean).join(" · ")}
                              </p>
                              <p className="text-sm text-[var(--dim)]">
                                {[ageText(p.birthDate), p.weightKg != null ? `${p.weightKg} kg` : ""].filter(Boolean).join(" · ") || "档案待补充"}
                              </p>
                            </div>
                            <button type="button" aria-label={`编辑${p.name}的档案`} onClick={() => setSheet({ type: "pet", pet: p })}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]"><Pencil size={16} /></button>
                          </div>
                          {p.notes && <p className="mt-2 text-sm leading-6 text-[var(--dim)]">{p.notes}</p>}
                          <button type="button" onClick={() => { setPetFilter(p.id); setTab("health"); }}
                            className="mt-3 flex w-full items-center justify-between rounded-2xl bg-[var(--surface2)] px-3.5 py-2.5 text-left text-sm">
                            <span>{next ? `下次：${next.title} · ${dueLabel(daysUntil(next.nextDate ?? ""))}` : "暂无待办提醒"}</span>
                            <ChevronRight size={16} aria-hidden />
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {tab === "health" && (
              <section className="mt-3" aria-label="健康记录">
                <SectionTitle icon={<HeartPulse size={20} />} title="健康记录" actionLabel="记一笔" onAction={() => setSheet({ type: "health" })} />
                <div className="mb-3 flex flex-wrap gap-2">
                  {HEALTH_PRESETS.map((preset) => (
                    <span key={preset.label} className="rounded-full bg-[var(--surface2)] px-3 py-1.5 text-xs text-[var(--dim)]">{preset.label}</span>
                  ))}
                </div>
                {filteredHealth.length === 0 ? (
                  <Empty text="还没有健康记录。点「记一笔」，选疫苗/驱虫模板，下次日期会自动算好。" />
                ) : (
                  <ul className="space-y-2">
                    {filteredHealth.map((h) => {
                      const pet = petById.get(h.petId);
                      const d = h.nextDate ? daysUntil(h.nextDate) : null;
                      return (
                        <li key={h.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                          <div className="flex items-start gap-3">
                            <span className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: pet?.color ?? "#0f766e" }}>{h.kind}</span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">{pet?.emoji} {pet?.name} · {h.title}</p>
                              <p className="text-sm text-[var(--dim)]">
                                {fmtDate(h.date)}{h.place ? ` · ${h.place}` : ""}{h.cost != null ? ` · ¥${h.cost}` : ""}
                              </p>
                              {h.nextDate && d !== null && (
                                <p className="text-sm font-medium" style={{ color: d < 0 ? "var(--coral)" : d <= 14 ? "var(--amber)" : "var(--accent)" }}>
                                  下次 {fmtDate(h.nextDate)}（{dueLabel(d)}）{h.intervalDays ? ` · 每 ${h.intervalDays} 天` : ""}
                                </p>
                              )}
                              {h.notes && <p className="mt-1 text-sm leading-6 text-[var(--dim)]">{h.notes}</p>}
                            </div>
                          </div>
                          <div className="mt-3 flex gap-2">
                            {h.nextDate && (
                              <button type="button" disabled={complete.isPending} onClick={() => complete.mutate(h.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-semibold text-[var(--on-accent)]">
                                <Check size={15} /> 今天已完成
                              </button>
                            )}
                            <button type="button" onClick={() => setSheet({ type: "health", record: h })} className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-sm">编辑</button>
                            <button type="button" aria-label={`删除记录${h.title}`}
                              onClick={() => setConfirm({ label: `删除「${h.title}」这条记录？`, run: () => delHealth.mutate(h.id) })}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-sm text-[var(--coral)]">
                              <Trash2 size={15} /> 删除
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {tab === "supplies" && (
              <section className="mt-3" aria-label="粮食与用品">
                <SectionTitle icon={<ShoppingBasket size={20} />} title="粮食与用品" actionLabel="添加用品" onAction={() => setSheet({ type: "supply" })} />
                {filteredSupplies.length === 0 ? (
                  <Empty text="还没有用品。添加猫粮/狗粮并填每日用量，就能看到还够吃几天、什么时候该补货。" />
                ) : (
                  <ul className="space-y-2">
                    {filteredSupplies.map((s) => {
                      const pet = s.petId ? petById.get(s.petId) : undefined;
                      const daysLeft = s.dailyUse && s.dailyUse > 0 ? Math.floor(s.stockQty / s.dailyUse) : null;
                      const alert = supplyAlert(s);
                      const pct = daysLeft === null ? null : Math.min(100, Math.round((daysLeft / 30) * 100));
                      return (
                        <li key={s.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                          <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">{s.name} <span className="ml-1 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs font-normal text-[var(--dim)]">{s.category}{pet ? ` · ${pet.name}` : " · 通用"}</span></p>
                              <p className="text-sm text-[var(--dim)]">
                                库存 <b className="text-[var(--text)]">{s.stockQty}{s.unit}</b>
                                {s.dailyUse ? ` · 每天约 ${s.dailyUse}${s.unit}` : ""}
                                {daysLeft !== null ? ` · 约够 ${daysLeft} 天` : ""}
                                {s.expiryDate ? ` · 保质期至 ${fmtDate(s.expiryDate)}` : ""}
                                {s.price != null ? ` · ¥${s.price}` : ""}
                              </p>
                              {alert && <p className="text-sm font-medium text-[var(--amber)]">⚠ {alert}</p>}
                              {s.notes && <p className="mt-1 text-sm text-[var(--dim)]">{s.notes}</p>}
                            </div>
                          </div>
                          {pct !== null && (
                            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]" role="img" aria-label={`约够 ${daysLeft} 天`}>
                              <div className="h-full rounded-full" style={{ width: `${Math.max(pct, 3)}%`, background: (daysLeft ?? 99) <= 7 ? "var(--coral)" : (daysLeft ?? 99) <= 14 ? "var(--amber)" : "var(--accent)" }} />
                            </div>
                          )}
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="text-xs text-[var(--dim)]">库存增减：</span>
                            {[-7, -1, 1, 7].map((n) => {
                              const delta = s.dailyUse ? n * s.dailyUse : n;
                              return (
                                <button key={n} type="button" disabled={adjust.isPending}
                                  aria-label={`${s.name}库存${n > 0 ? "增加" : "减少"}${s.dailyUse ? `${Math.abs(n)}天用量` : Math.abs(n)}`}
                                  onClick={() => adjust.mutate({ id: s.id, delta: Math.round(delta * 100) / 100 })}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-[var(--surface2)] px-3 py-1.5 text-sm">
                                  {n > 0 ? <Plus size={14} /> : <Minus size={14} />}{s.dailyUse ? `${Math.abs(n)}天量` : Math.abs(n)}
                                </button>
                              );
                            })}
                            <span className="flex-1" />
                            <button type="button" onClick={() => setSheet({ type: "supply", supply: s })} className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-sm">编辑</button>
                            <button type="button" aria-label={`删除用品${s.name}`}
                              onClick={() => setConfirm({ label: `删除用品「${s.name}」？`, run: () => delSupply.mutate(s.id) })}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-sm text-[var(--coral)]">
                              <Trash2 size={15} /> 删除
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {tab === "diary" && (
              <section className="mt-3" aria-label="宠物日记">
                <SectionTitle icon={<BookHeart size={20} />} title="宠物日记" actionLabel="写日记" onAction={() => setSheet({ type: "diary" })} />
                <WeightChart diary={filteredDiary} petFilter={petFilter} petById={petById} />
                {filteredDiary.length === 0 ? (
                  <Empty text="还没有日记。记下今天的体重、心情和食欲，慢慢就能看出变化。" />
                ) : (
                  <ul className="space-y-2">
                    {filteredDiary.map((d) => {
                      const pet = petById.get(d.petId);
                      return (
                        <li key={d.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                          <div className="flex items-center gap-2 text-sm text-[var(--dim)]">
                            <CalendarDays size={15} aria-hidden /> {fmtDate(d.date)}
                            <span className="font-semibold text-[var(--text)]">{pet?.emoji} {pet?.name}</span>
                            {d.weightKg != null && <span className="inline-flex items-center gap-1"><Scale size={14} aria-hidden />{d.weightKg} kg</span>}
                            {d.mood && <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs">心情 · {d.mood}</span>}
                            {d.appetite && <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs">食欲 · {d.appetite}</span>}
                          </div>
                          {d.content && <p className="mt-2 leading-6">{d.content}</p>}
                          <div className="mt-2 flex gap-2">
                            <button type="button" onClick={() => setSheet({ type: "diary", entry: d })} className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-sm">编辑</button>
                            <button type="button" aria-label="删除这篇日记"
                              onClick={() => setConfirm({ label: "删除这篇日记？", run: () => delDiary.mutate(d.id) })}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-3.5 py-1.5 text-sm text-[var(--coral)]">
                              <Trash2 size={15} /> 删除
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Bottom nav */}
      {data && pets.length > 0 && (
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur" aria-label="主导航">
          <div className="mx-auto grid max-w-3xl grid-cols-4">
            {([
              { key: "home", label: "首页", icon: <PawPrint size={22} /> },
              { key: "health", label: "健康", icon: <HeartPulse size={22} /> },
              { key: "supplies", label: "用品", icon: <ShoppingBasket size={22} /> },
              { key: "diary", label: "日记", icon: <BookHeart size={22} /> },
            ] as { key: Tab; label: string; icon: ReactNode }[]).map((item) => (
              <button key={item.key} type="button" onClick={() => setTab(item.key)} aria-current={tab === item.key ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs ${tab === item.key ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                {item.icon}{item.label}
                {item.key === "health" && overdue.length > 0 && (
                  <span className="absolute right-[calc(50%-22px)] top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--coral)] px-1 text-[11px] font-bold text-white">{overdue.length}</span>
                )}
                {item.key === "supplies" && lowSupplies.length > 0 && (
                  <span className="absolute right-[calc(50%-22px)] top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--amber)] px-1 text-[11px] font-bold text-white">{lowSupplies.length}</span>
                )}
              </button>
            ))}
          </div>
        </nav>
      )}

      {sheet && (
        <SheetShell onClose={() => setSheet(null)}>
          {sheet.type === "pet" && (
            <PetForm pet={sheet.pet} onDone={() => { setSheet(null); invalidate(); }}
              onDelete={sheet.pet ? () => { const p = sheet.pet; setSheet(null); if (p) setConfirm({ label: `删除「${p.name}」的档案？其健康记录和日记也会一并删除。`, run: () => delPet.mutate(p.id) }); } : undefined} />
          )}
          {sheet.type === "health" && <HealthForm pets={pets} record={sheet.record} defaultPetId={petFilter || pets[0]?.id || 0} onDone={() => { setSheet(null); invalidate(); }} />}
          {sheet.type === "supply" && <SupplyForm pets={pets} supply={sheet.supply} defaultPetId={petFilter} onDone={() => { setSheet(null); invalidate(); }} />}
          {sheet.type === "diary" && <DiaryForm pets={pets} entry={sheet.entry} defaultPetId={petFilter || pets[0]?.id || 0} onDone={() => { setSheet(null); invalidate(); }} />}
        </SheetShell>
      )}

      {confirm && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 p-4 sm:items-center" role="alertdialog" aria-label="确认操作">
          <div className="w-full max-w-sm rounded-[26px] bg-[var(--surface)] p-5">
            <p className="font-semibold">{confirm.label}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">删除后无法恢复。</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirm(null)} className="rounded-full bg-[var(--surface2)] py-2.5 font-medium">取消</button>
              <button type="button" onClick={() => { confirm.run(); setConfirm(null); }} className="rounded-full bg-[var(--coral)] py-2.5 font-semibold text-white">确认删除</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function supplyAlert(s: Supply): string | null {
  const msgs: string[] = [];
  if (s.dailyUse && s.dailyUse > 0) {
    const days = Math.floor(s.stockQty / s.dailyUse);
    if (days <= 7) msgs.push(`约够 ${days} 天，该补货了`);
  }
  if (s.lowThreshold != null && s.stockQty <= s.lowThreshold) msgs.push(`库存已低于提醒线 ${s.lowThreshold}${s.unit}`);
  if (s.expiryDate) {
    const d = daysUntil(s.expiryDate);
    if (d < 0) msgs.push("已过保质期");
    else if (d <= 30) msgs.push(`保质期还剩 ${d} 天`);
  }
  return msgs.length ? msgs.join(" · ") : null;
}

function Chip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full px-4 py-2 text-sm font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)] shadow-sm"}`}>
      {label}
    </button>
  );
}
function Stat({ value, label, danger, warn }: { value: string; label: string; danger?: boolean; warn?: boolean }) {
  return (
    <div className="rounded-3xl bg-[var(--surface)] px-2 py-3 text-center shadow-sm">
      <p className="font-display text-2xl leading-none" style={{ color: danger ? "var(--coral)" : warn ? "var(--amber)" : undefined }}>{value}</p>
      <p className="mt-1.5 text-xs text-[var(--dim)]">{label}</p>
    </div>
  );
}
function SectionTitle({ icon, title, actionLabel, onAction }: { icon: ReactNode; title: string; actionLabel: string; onAction: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="font-display flex items-center gap-2 text-xl"><span className="text-[var(--accent)]">{icon}</span>{title}</h2>
      <button type="button" onClick={onAction} className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-semibold text-[var(--accent)] shadow-sm">
        <Plus size={15} /> {actionLabel}
      </button>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <p className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/60 px-4 py-6 text-center text-sm leading-6 text-[var(--dim)]">{text}</p>;
}

function WeightChart({ diary, petFilter, petById }: { diary: Diary[]; petFilter: number; petById: Map<number, Pet> }) {
  const points = diary.filter((d) => d.weightKg != null && (petFilter === 0 ? d.petId === diary.find((x) => x.weightKg != null)?.petId : true))
    .slice().sort((a, b) => a.date.localeCompare(b.date));
  if (points.length < 2) return null;
  const pet = petById.get(points[0]?.petId ?? 0);
  const weights = points.map((p) => p.weightKg ?? 0);
  const min = Math.min(...weights), max = Math.max(...weights);
  const span = max - min || 1;
  const W = 320, H = 90, PAD = 10;
  const coords = points.map((p, i) => {
    const x = PAD + (i / (points.length - 1)) * (W - PAD * 2);
    const y = H - PAD - (((p.weightKg ?? 0) - min) / span) * (H - PAD * 2);
    return `${x},${y}`;
  }).join(" ");
  const last = points[points.length - 1];
  const first = points[0];
  const diff = (last?.weightKg ?? 0) - (first?.weightKg ?? 0);
  return (
    <div className="mb-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <p className="text-sm font-semibold">{pet?.emoji} {pet?.name} 体重趋势
        <span className="ml-2 font-normal text-[var(--dim)]">{first?.weightKg} → {last?.weightKg} kg（{diff >= 0 ? "+" : ""}{diff.toFixed(2)} kg）</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`体重从 ${first?.weightKg} 公斤到 ${last?.weightKg} 公斤`}>
        <polyline points={coords} fill="none" stroke={pet?.color ?? "#0f766e"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => {
          const [x = 0, y = 0] = (coords.split(" ")[i] ?? "0,0").split(",").map(Number);
          return <circle key={p.id} cx={x} cy={y} r="4" fill={pet?.color ?? "#0f766e"} />;
        })}
      </svg>
      <p className="flex justify-between text-xs text-[var(--dim)]"><span>{fmtDate(first?.date ?? null)}</span><span>{fmtDate(last?.date ?? null)}</span></p>
    </div>
  );
}

function SheetShell({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 sm:items-center" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[var(--surface)] p-5 pb-safe sm:rounded-[28px]">
        <div className="mb-3 flex justify-end">
          <button type="button" onClick={onClose} aria-label="关闭" className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface2)]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]";
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-[var(--dim)]">{label}</span>
      {children}
    </label>
  );
}
function FormShell({ title, error, pending, submitLabel, onSubmit, children, onDelete }: {
  title: string; error: string; pending: boolean; submitLabel: string;
  onSubmit: () => void; children: ReactNode; onDelete?: () => void;
}) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <h2 className="font-display mb-4 text-2xl">{title}</h2>
      <div className="space-y-3">{children}</div>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--coral)]">{error}</p>}
      <button type="submit" disabled={pending} className="mt-5 w-full rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-60">
        {pending ? "保存中…" : submitLabel}
      </button>
      {onDelete && (
        <button type="button" onClick={onDelete} className="mt-2 w-full rounded-full bg-[var(--surface2)] py-2.5 text-sm font-medium text-[var(--coral)]">删除这只宠物</button>
      )}
    </form>
  );
}
function useSave(onDone: () => void) {
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => { await fn(); },
    onSuccess: onDone,
    onError: (e: Error) => setError(e.message),
  });
  return { error, setError, pending: save.isPending, run: (fn: () => Promise<unknown>) => save.mutate(fn) };
}

function PetForm({ pet, onDone, onDelete }: { pet?: Pet; onDone: () => void; onDelete?: () => void }) {
  const [name, setName] = useState(pet?.name ?? "");
  const [species, setSpecies] = useState(pet?.species ?? "猫");
  const [emoji, setEmoji] = useState(pet?.emoji ?? "🐱");
  const [color, setColor] = useState(pet?.color ?? COLORS[0] ?? "#0f766e");
  const [breed, setBreed] = useState(pet?.breed ?? "");
  const [gender, setGender] = useState(pet?.gender ?? "");
  const [birthDate, setBirthDate] = useState(pet?.birthDate ?? "");
  const [adoptDate, setAdoptDate] = useState(pet?.adoptDate ?? "");
  const [weight, setWeight] = useState(pet?.weightKg != null ? String(pet.weightKg) : "");
  const [notes, setNotes] = useState(pet?.notes ?? "");
  const { error, setError, pending, run } = useSave(onDone);
  return (
    <FormShell title={pet ? `编辑 ${pet.name}` : "添加宠物"} error={error} pending={pending}
      submitLabel={pet ? "保存档案" : "添加宠物"} onDelete={onDelete}
      onSubmit={() => {
        if (!name.trim()) { setError("请先填宠物名字"); return; }
        const payload = { name: name.trim(), species, breed, gender, birthDate: birthDate || null, adoptDate: adoptDate || null, weightKg: numOrNull(weight), color, emoji, notes };
        run(async () => { if (pet) await api.updatePet({ id: pet.id, ...payload }); else await api.addPet(payload); });
      }}>
      <Field label="名字 *"><input aria-label="宠物名字" className={inputCls} value={name} {...FIELDS.addPet.name} onChange={(e) => setName(e.target.value)} placeholder="比如：团团" /></Field>
      <Field label="种类">
        <div className="flex flex-wrap gap-2" role="group" aria-label="选择种类">
          {SPECIES.map((s) => (
            <button key={s.name} type="button" aria-pressed={species === s.name}
              onClick={() => { setSpecies(s.name); setEmoji(s.emoji); }}
              className={`rounded-full px-3.5 py-2 text-sm ${species === s.name ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>
              {s.emoji} {s.name}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="品种"><input aria-label="品种" className={inputCls} value={breed} {...FIELDS.addPet.breed} onChange={(e) => setBreed(e.target.value)} placeholder="英短 / 柯基…" /></Field>
        <Field label="性别">
          <select aria-label="性别" className={inputCls} value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">未填</option><option>弟弟</option><option>妹妹</option><option>已绝育弟弟</option><option>已绝育妹妹</option>
          </select>
        </Field>
        <Field label="生日"><input aria-label="生日" type="date" className={inputCls} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></Field>
        <Field label="到家日"><input aria-label="到家日" type="date" className={inputCls} value={adoptDate} onChange={(e) => setAdoptDate(e.target.value)} /></Field>
        <Field label="体重（kg）"><input aria-label="体重公斤" type="number" step="0.01" min="0" className={inputCls} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="4.2" /></Field>
        <Field label="头像颜色">
          <div className="flex flex-wrap gap-2 py-1" role="group" aria-label="选择头像颜色">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={`颜色 ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
                className={`h-9 w-9 rounded-full ${color === c ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`} style={{ background: c }} />
            ))}
          </div>
        </Field>
      </div>
      <Field label="备注（过敏、性格、常用医院…）"><textarea aria-label="备注" className={inputCls} rows={3} {...FIELDS.addPet.notes} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
    </FormShell>
  );
}

function HealthForm({ pets, record, defaultPetId, onDone }: { pets: Pet[]; record?: Health; defaultPetId: number; onDone: () => void }) {
  const [petId, setPetId] = useState(record?.petId ?? defaultPetId);
  const [kind, setKind] = useState(record?.kind ?? "疫苗");
  const [title, setTitle] = useState(record?.title ?? "");
  const [date, setDate] = useState(record?.date ?? todayStr());
  const [interval, setIntervalDays] = useState(record?.intervalDays != null ? String(record.intervalDays) : "");
  const [nextDate, setNextDate] = useState(record?.nextDate ?? "");
  const [place, setPlace] = useState(record?.place ?? "");
  const [cost, setCost] = useState(record?.cost != null ? String(record.cost) : "");
  const [notes, setNotes] = useState(record?.notes ?? "");
  const { error, setError, pending, run } = useSave(onDone);

  const applyInterval = (base: string, days: string) => {
    const n = numOrNull(days);
    if (n && n > 0 && base) setNextDate(addDays(base, n));
  };
  return (
    <FormShell title={record ? "编辑健康记录" : "记一笔健康记录"} error={error} pending={pending} submitLabel="保存记录"
      onSubmit={() => {
        if (!title.trim()) { setError("请填项目名称，比如「体内驱虫」"); return; }
        if (!petId) { setError("请先选择宠物"); return; }
        const payload = { petId, kind, title: title.trim(), date, nextDate: nextDate || null, intervalDays: numOrNull(interval), place, cost: numOrNull(cost), notes };
        run(async () => { if (record) await api.updateHealth({ id: record.id, ...payload }); else await api.addHealth(payload); });
      }}>
      {!record && (
        <Field label="常用模板（点选自动填周期）">
          <div className="flex flex-wrap gap-2">
            {HEALTH_PRESETS.map((p) => (
              <button key={p.label} type="button" className="rounded-full bg-[var(--surface2)] px-3 py-1.5 text-sm"
                onClick={() => { setKind(p.kind); setTitle(p.title); setIntervalDays(String(p.interval)); applyInterval(date, String(p.interval)); }}>
                {p.label}
              </button>
            ))}
          </div>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="宠物">
          <select aria-label="选择宠物" className={inputCls} value={petId} onChange={(e) => setPetId(Number(e.target.value))}>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select>
        </Field>
        <Field label="类型">
          <select aria-label="记录类型" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            {HEALTH_KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
        </Field>
      </div>
      <Field label="项目名称 *"><input aria-label="项目名称" className={inputCls} value={title} {...FIELDS.addHealth.title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：猫三联第二针" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="本次日期"><input aria-label="本次日期" type="date" className={inputCls} value={date} onChange={(e) => { setDate(e.target.value); applyInterval(e.target.value, interval); }} /></Field>
        <Field label="周期（天，可空）"><input aria-label="周期天数" type="number" min="1" className={inputCls} value={interval} onChange={(e) => { setIntervalDays(e.target.value); applyInterval(date, e.target.value); }} placeholder="365" /></Field>
        <Field label="下次日期（提醒）"><input aria-label="下次日期" type="date" className={inputCls} value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>
        <Field label="花费（元，可空）"><input aria-label="花费元" type="number" step="0.01" min="0" className={inputCls} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="120" /></Field>
      </div>
      <Field label="地点 / 医院"><input aria-label="地点或医院" className={inputCls} value={place} {...FIELDS.addHealth.place} onChange={(e) => setPlace(e.target.value)} placeholder="比如：XX 宠物医院" /></Field>
      <Field label="备注"><textarea aria-label="备注" className={inputCls} rows={2} {...FIELDS.addHealth.notes} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="疫苗品牌、医生交代、反应情况…" /></Field>
    </FormShell>
  );
}

function SupplyForm({ pets, supply, defaultPetId, onDone }: { pets: Pet[]; supply?: Supply; defaultPetId: number; onDone: () => void }) {
  const [petId, setPetId] = useState(supply?.petId ?? (defaultPetId || 0));
  const [name, setName] = useState(supply?.name ?? "");
  const [category, setCategory] = useState(supply?.category ?? "主粮");
  const [stock, setStock] = useState(supply ? String(supply.stockQty) : "");
  const [unit, setUnit] = useState(supply?.unit ?? "g");
  const [dailyUse, setDailyUse] = useState(supply?.dailyUse != null ? String(supply.dailyUse) : "");
  const [low, setLow] = useState(supply?.lowThreshold != null ? String(supply.lowThreshold) : "");
  const [expiry, setExpiry] = useState(supply?.expiryDate ?? "");
  const [price, setPrice] = useState(supply?.price != null ? String(supply.price) : "");
  const [notes, setNotes] = useState(supply?.notes ?? "");
  const { error, setError, pending, run } = useSave(onDone);
  const daysLeft = numOrNull(stock) !== null && numOrNull(dailyUse) ? Math.floor((numOrNull(stock) ?? 0) / (numOrNull(dailyUse) ?? 1)) : null;
  return (
    <FormShell title={supply ? "编辑用品" : "添加粮食 / 用品"} error={error} pending={pending} submitLabel="保存用品"
      onSubmit={() => {
        if (!name.trim()) { setError("请填用品名称，比如「XX 猫粮」"); return; }
        if (numOrNull(stock) === null) { setError("请填当前库存数量"); return; }
        const payload = { petId: petId || null, name: name.trim(), category, stockQty: numOrNull(stock) ?? 0, unit, dailyUse: numOrNull(dailyUse), lowThreshold: numOrNull(low), expiryDate: expiry || null, price: numOrNull(price), notes };
        run(async () => { if (supply) await api.updateSupply({ id: supply.id, ...payload }); else await api.addSupply(payload); });
      }}>
      <Field label="名称 *"><input aria-label="用品名称" className={inputCls} value={name} {...FIELDS.addSupply.name} onChange={(e) => setName(e.target.value)} placeholder="比如：XX 全价猫粮 2kg" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="分类">
          <select aria-label="用品分类" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {SUPPLY_CATS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="归属宠物">
          <select aria-label="归属宠物" className={inputCls} value={petId} onChange={(e) => setPetId(Number(e.target.value))}>
            <option value={0}>通用</option>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select>
        </Field>
        <Field label="当前库存 *"><input aria-label="当前库存" type="number" step="0.01" min="0" className={inputCls} value={stock} onChange={(e) => setStock(e.target.value)} placeholder="2000" /></Field>
        <Field label="单位">
          <select aria-label="单位" className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)}>
            {["g", "kg", "ml", "L", "袋", "罐", "包", "个", "片"].map((u) => <option key={u}>{u}</option>)}
          </select>
        </Field>
        <Field label="每日用量（同单位）"><input aria-label="每日用量" type="number" step="0.01" min="0" className={inputCls} value={dailyUse} onChange={(e) => setDailyUse(e.target.value)} placeholder="60" /></Field>
        <Field label="低库存提醒线"><input aria-label="低库存提醒线" type="number" step="0.01" min="0" className={inputCls} value={low} onChange={(e) => setLow(e.target.value)} placeholder="500" /></Field>
        <Field label="保质期至"><input aria-label="保质期至" type="date" className={inputCls} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
        <Field label="入手价（元）"><input aria-label="入手价元" type="number" step="0.01" min="0" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="199" /></Field>
      </div>
      {daysLeft !== null && <p className="rounded-2xl bg-[var(--surface2)] px-3.5 py-2.5 text-sm">按每日用量估算，当前库存约够 <b>{daysLeft} 天</b>，预计 {fmtDate(addDays(todayStr(), daysLeft))} 前后用完。</p>}
      <Field label="备注"><textarea aria-label="备注" className={inputCls} rows={2} {...FIELDS.addSupply.notes} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="购买渠道、口味偏好…" /></Field>
    </FormShell>
  );
}

function DiaryForm({ pets, entry, defaultPetId, onDone }: { pets: Pet[]; entry?: Diary; defaultPetId: number; onDone: () => void }) {
  const [petId, setPetId] = useState(entry?.petId ?? defaultPetId);
  const [date, setDate] = useState(entry?.date ?? todayStr());
  const [weight, setWeight] = useState(entry?.weightKg != null ? String(entry.weightKg) : "");
  const [mood, setMood] = useState(entry?.mood ?? "");
  const [appetite, setAppetite] = useState(entry?.appetite ?? "");
  const [content, setContent] = useState(entry?.content ?? "");
  const { error, setError, pending, run } = useSave(onDone);
  return (
    <FormShell title={entry ? "编辑日记" : "写宠物日记"} error={error} pending={pending} submitLabel="保存日记"
      onSubmit={() => {
        if (!petId) { setError("请先选择宠物"); return; }
        if (!content.trim() && !weight && !mood && !appetite) { setError("至少记一点内容、体重或状态吧"); return; }
        const payload = { petId, date, weightKg: numOrNull(weight), mood, appetite, content: content.trim() };
        run(async () => { if (entry) await api.updateDiary({ id: entry.id, ...payload }); else await api.addDiary(payload); });
      }}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="宠物">
          <select aria-label="选择宠物" className={inputCls} value={petId} onChange={(e) => setPetId(Number(e.target.value))}>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select>
        </Field>
        <Field label="日期"><input aria-label="日记日期" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="体重（kg，可空）"><input aria-label="体重公斤" type="number" step="0.01" min="0" className={inputCls} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="4.25" /></Field>
      </div>
      <Field label="心情">
        <div className="flex flex-wrap gap-2" role="group" aria-label="选择心情">
          {MOODS.map((m) => (
            <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(mood === m ? "" : m)}
              className={`rounded-full px-3.5 py-2 text-sm ${mood === m ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{m}</button>
          ))}
        </div>
      </Field>
      <Field label="食欲">
        <div className="flex flex-wrap gap-2" role="group" aria-label="选择食欲">
          {APPETITES.map((a) => (
            <button key={a} type="button" aria-pressed={appetite === a} onClick={() => setAppetite(appetite === a ? "" : a)}
              className={`rounded-full px-3.5 py-2 text-sm ${appetite === a ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{a}</button>
          ))}
        </div>
      </Field>
      <Field label="今天发生了什么"><textarea aria-label="日记内容" className={inputCls} rows={4} {...FIELDS.addDiary.content} value={content} onChange={(e) => setContent(e.target.value)} placeholder="第一次自己跳上窗台，盯着窗外看了好久…" /></Field>
    </FormShell>
  );
}
