import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Column,
  Content,
  Grid,
  Header,
  HeaderName,
  InlineNotification,
  Layer,
  Search,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  TextArea,
  Theme,
} from "@carbon/react";
import { AclApiClient, type AuthAdapter, type EntryDetail, type ReviewQueueEntry, type SearchResult } from "./api";

type Language = "ar" | "en";

const copy = {
  ar: {
    workspace: "مساحة التحرير",
    subtitle: "المعجم العربي الشامل",
    search: "البحث في المداخل",
    searchPlaceholder: "ابحث عن كلمة أو صيغة...",
    runSearch: "بحث",
    results: "نتائج البحث",
    entry: "المدخل المعجمي",
    selectEntry: "اختر مدخلاً لعرض تفاصيله",
    status: "الحالة التحريرية",
    version: "الإصدار",
    transition: "نقل الحالة",
    targetStatus: "الحالة التالية",
    note: "ملاحظة تحريرية",
    apply: "تنفيذ الانتقال",
    noResults: "لا توجد نتائج",
    configure: "يلزم ربط موفر الهوية قبل استخدام واجهات API.",
    sourcePanel: "المصادر والشواهد",
    sourceHint: "تتم إدارة المصادر والشواهد عبر واجهة API؛ ستضاف أدواتها التحريرية في دفعة لاحقة.",
    searchError: "تعذر تنفيذ البحث",
    detailError: "تعذر تحميل المدخل",
    transitionDone: "تم إرسال طلب الانتقال",
    arabic: "العربية",
    english: "English",
    lemma: "اللفظ",
    field: "حقل المطابقة",
    score: "الترتيب",
    reviewQueue: "قائمة المراجعة",
    refreshQueue: "تحديث القائمة",
    awaitingReview: "بانتظار المراجعة",
    awaitingArbitration: "بانتظار التحكيم",
    decision: "قرار المراجع",
    approve: "اعتماد",
    changes: "طلب تعديلات",
    arbitrate: "إحالة للتحكيم",
    reject: "رفض",
    submitDecision: "تسجيل القرار",
    reviewSaved: "تم تسجيل قرار المراجعة",
    emptyQueue: "لا توجد مداخل بانتظار الإجراء",
  },
  en: {
    workspace: "Editorial workspace",
    subtitle: "Arabic Comprehensive Lexicon",
    search: "Lexical search",
    searchPlaceholder: "Search a lemma or form...",
    runSearch: "Search",
    results: "Search results",
    entry: "Lexical entry",
    selectEntry: "Select an entry to inspect its details",
    status: "Editorial status",
    version: "Version",
    transition: "Change status",
    targetStatus: "Next status",
    note: "Editorial note",
    apply: "Apply transition",
    noResults: "No results",
    configure: "Connect an identity provider before using the API.",
    sourcePanel: "Sources and attestations",
    sourceHint: "Source and attestation services are available through the API; their editorial tools will follow in a later increment.",
    searchError: "Search failed",
    detailError: "Could not load entry",
    transitionDone: "Transition request submitted",
    arabic: "العربية",
    english: "English",
    lemma: "Lemma",
    field: "Matched field",
    score: "Score",
    reviewQueue: "Review queue",
    refreshQueue: "Refresh queue",
    awaitingReview: "Awaiting review",
    awaitingArbitration: "Awaiting arbitration",
    decision: "Reviewer decision",
    approve: "Approve",
    changes: "Request changes",
    arbitrate: "Escalate to arbitration",
    reject: "Reject",
    submitDecision: "Record decision",
    reviewSaved: "Review decision recorded",
    emptyQueue: "No entries are awaiting action",
  },
} as const;

interface AppProps {
  auth?: AuthAdapter;
  apiBaseUrl?: string;
}

export function App({ auth, apiBaseUrl = "" }: AppProps) {
  const [language, setLanguage] = useState<Language>("ar");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<EntryDetail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [targetStatus, setTargetStatus] = useState("under_review");
  const [note, setNote] = useState("");
  const [queue, setQueue] = useState<ReviewQueueEntry[]>([]);
  const [queueStatus, setQueueStatus] = useState<"under_review" | "under_arbitration">("under_review");
  const [decision, setDecision] = useState<"approve" | "request_changes" | "arbitrate" | "reject">("approve");
  const [reviewNote, setReviewNote] = useState("");
  const t = copy[language];
  const api = useMemo(() => auth ? new AclApiClient(apiBaseUrl, auth) : null, [apiBaseUrl, auth]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  async function runSearch() {
    if (!api) {
      setError(t.configure);
      return;
    }
    if (!query.trim()) return;
    setBusy(true);
    setError("");
    setMessage("");
    setSelected(null);
    try {
      const response = await api.search(query.trim());
      setResults(response.results);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.searchError);
    } finally {
      setBusy(false);
    }
  }

  async function openEntry(publicId: string) {
    if (!api) return;
    setBusy(true);
    setError("");
    try {
      setSelected(await api.getEntry(publicId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.detailError);
    } finally {
      setBusy(false);
    }
  }

  async function loadQueue(status = queueStatus) {
    if (!api) { setError(t.configure); return; }
    setBusy(true); setError("");
    try {
      const response = await api.reviewQueue(status);
      setQueue(response.entries);
      setQueueStatus(status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.searchError);
    } finally { setBusy(false); }
  }

  async function submitReview(entry: ReviewQueueEntry) {
    if (!api) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await api.recordReview(entry.public_id, entry.version_no, decision, reviewNote || undefined);
      setMessage(t.reviewSaved);
      setReviewNote("");
      await loadQueue(queueStatus);
      if (selected?.public_id === entry.public_id) setSelected(await api.getEntry(entry.public_id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.searchError);
    } finally { setBusy(false); }
  }

  async function applyTransition() {
    if (!api || !selected) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.transition(selected.public_id, targetStatus, selected.version_no, note || undefined);
      setMessage(t.transitionDone);
      setSelected(await api.getEntry(selected.public_id));
      setNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Theme theme="g10">
      <div className="acl-workspace">
        <Header aria-label="ACL editorial workspace">
          <HeaderName href="#" prefix="ACL">{t.workspace}</HeaderName>
          <div style={{ marginInlineStart: "auto", display: "flex", alignItems: "center", gap: "0.5rem", paddingInline: "1rem" }}>
            <Button kind={language === "ar" ? "primary" : "tertiary"} size="sm" onClick={() => setLanguage("ar")}>{t.arabic}</Button>
            <Button kind={language === "en" ? "primary" : "tertiary"} size="sm" onClick={() => setLanguage("en")}>{t.english}</Button>
            <Button kind="tertiary" size="sm" onClick={() => void loadQueue()} disabled={busy}>{t.reviewQueue}</Button>
          </div>
        </Header>
        <Content>
          <Grid fullWidth>
            <Column sm={4} md={8} lg={16}>
              <div className="acl-page-heading">
                <h1>{t.subtitle}</h1>
              </div>
              {!auth && (
                <InlineNotification
                  kind="info"
                  lowContrast
                  title={t.configure}
                  subtitle="The host application must inject an AuthAdapter. No token is stored in browser storage."
                  hideCloseButton
                />
              )}
              {error && <InlineNotification kind="error" lowContrast title={t.searchError} subtitle={error} />}
              {message && <InlineNotification kind="success" lowContrast title={message} />}
              <Layer>
                <h3>{t.search}</h3>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "end" }}>
                  <div style={{ flex: 1 }}>
                    <Search
                      id="acl-search"
                      labelText={t.search}
                      placeholder={t.searchPlaceholder}
                      value={query}
                      onChange={(event) => setQuery(event.currentTarget.value)}
                      onKeyDown={(event) => { if (event.key === "Enter") void runSearch(); }}
                    />
                  </div>
                  <Button kind="primary" onClick={() => void runSearch()} disabled={busy || !query.trim()}>{t.runSearch}</Button>
                </div>
              </Layer>
              <Layer className="acl-review-queue">
                <h3>{t.reviewQueue}</h3>
                <div className="acl-queue-toolbar">
                  <Select id="acl-queue-status" labelText={t.reviewQueue} value={queueStatus} onChange={(event) => void loadQueue(event.currentTarget.value as "under_review" | "under_arbitration")}>
                    <SelectItem value="under_review" text={t.awaitingReview} />
                    <SelectItem value="under_arbitration" text={t.awaitingArbitration} />
                  </Select>
                  <Button kind="tertiary" size="md" disabled={busy} onClick={() => void loadQueue()}>{t.refreshQueue}</Button>
                </div>
                {queue.length === 0 ? <p>{t.emptyQueue}</p> : (
                  <Table size="lg" aria-label={t.reviewQueue}>
                    <TableHead><TableRow><TableHeader>{t.lemma}</TableHeader><TableHeader>{t.status}</TableHeader><TableHeader>{t.version}</TableHeader><TableHeader /></TableRow></TableHead>
                    <TableBody>{queue.map((entry) => <TableRow key={entry.public_id}>
                      <TableCell>{entry.lemma ?? entry.public_id}</TableCell>
                      <TableCell><Tag type={entry.editorial_status === "under_arbitration" ? "purple" : "blue"}>{entry.editorial_status}</Tag></TableCell>
                      <TableCell>{entry.version_no}</TableCell>
                      <TableCell><Button kind="ghost" size="sm" onClick={() => void openEntry(entry.public_id)}>{entry.public_id}</Button></TableCell>
                    </TableRow>)}</TableBody>
                  </Table>
                )}
                <div className="acl-review-actions">
                  <Select id="acl-review-decision" labelText={t.decision} value={decision} onChange={(event) => setDecision(event.currentTarget.value as typeof decision)}>
                    <SelectItem value="approve" text={t.approve} />
                    <SelectItem value="request_changes" text={t.changes} />
                    {queueStatus === "under_review" && <SelectItem value="arbitrate" text={t.arbitrate} />}
                    <SelectItem value="reject" text={t.reject} />
                  </Select>
                  <TextArea id="acl-review-note" labelText={t.note} value={reviewNote} onChange={(event) => setReviewNote(event.currentTarget.value)} rows={2} />
                  <p>{language === "ar" ? "اختر مدخلاً من القائمة ثم افتحه لمراجعة تفاصيله قبل تسجيل القرار." : "Open an entry from the queue and inspect its details before recording a decision."}</p>
                  {selected && queue.some((entry) => entry.public_id === selected.public_id) && <Button kind="primary" disabled={busy} onClick={() => void submitReview(queue.find((entry) => entry.public_id === selected.public_id)!)}>{t.submitDecision}</Button>}
                </div>
              </Layer>
              <div className="acl-results">
                <h4>{t.results}</h4>
                {results.length === 0 ? (
                  <p>{t.noResults}</p>
                ) : (
                  <Table size="lg" aria-label={t.results}>
                    <TableHead>
                      <TableRow>
                        <TableHeader>{t.lemma}</TableHeader>
                        <TableHeader>{t.field}</TableHeader>
                        <TableHeader>{t.score}</TableHeader>
                        <TableHeader />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {results.map((row) => (
                        <TableRow key={row.public_id}>
                          <TableCell>{row.matched_text}</TableCell>
                          <TableCell>{row.matched_field}</TableCell>
                          <TableCell>{row.score}</TableCell>
                          <TableCell>
                            <Button kind="ghost" size="sm" onClick={() => void openEntry(row.public_id)}>{row.public_id}</Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
              {selected && (
                <div className="acl-entry-detail">
                  <Layer>
                    <h3>{t.entry}: {selected.lemma}</h3>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                      <Tag type="blue">{selected.editorial_status}</Tag>
                      <span>{selected.public_id}</span>
                      <span>{t.version}: {selected.version_no}</span>
                    </div>
                    {selected.senses.map((sense) => (
                      <section key={sense.id}>
                        <h4>{sense.id}</h4>
                        <Tag type={sense.status === "published" ? "green" : "gray"}>{sense.status}</Tag>
                        {sense.definitions.map((definition, index) => (
                          <p key={index}><strong>{definition.language.toUpperCase()}:</strong> {definition.text}</p>
                        ))}
                      </section>
                    ))}
                    <div className="acl-entry-actions">
                      <div>
                        <Select
                          id="acl-next-status"
                          labelText={t.targetStatus}
                          value={targetStatus}
                          onChange={(event) => setTargetStatus(event.currentTarget.value)}
                        >
                          <SelectItem value="under_review" text="Under review" />

                        </Select>
                      </div>
                      <div style={{ flex: 1, minWidth: "16rem" }}>
                        <TextArea
                          id="acl-editorial-note"
                          labelText={t.note}
                          value={note}
                          onChange={(event) => setNote(event.currentTarget.value)}
                          rows={2}
                        />
                      </div>
                      <Button kind="primary" disabled={busy} onClick={() => void applyTransition()}>{t.apply}</Button>
                    </div>
                  </Layer>
                </div>
              )}
              <div className="acl-entry-detail">
                <Layer>
                  <h3>{t.sourcePanel}</h3>
                  <p>{t.sourceHint}</p>
                </Layer>
              </div>
            </Column>
          </Grid>
        </Content>
      </div>
    </Theme>
  );
}
