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
  TextInput,
  Theme,
} from "@carbon/react";
import { AclApiClient, type AuthAdapter, type EntryDetail, type SearchResult, type ReviewQueueItem } from "./api";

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
    sourceHint: "أدخل بيانات المصدر ثم أضف شاهداً قصيراً.",
    queue: "قائمة المراجعة",
    loadQueue: "تحميل قائمة المراجعة",
    sourcePublicId: "المعرف العام للمصدر",
    sourceTitle: "عنوان المصدر",
    sourceType: "نوع المصدر",
    rightsStatus: "حالة الحقوق",
    licenseName: "الترخيص أو مرجع الإذن",
    createSource: "إنشاء المصدر",
    attestationPublicId: "معرف الشاهد",
    attestationSourceId: "المعرف الداخلي للمصدر",
    attestationText: "نص الشاهد (مقتطف)",
    locator: "موضع الشاهد",
    createAttestation: "إضافة الشاهد",
    searchError: "تعذر تنفيذ البحث",
    detailError: "تعذر تحميل المدخل",
    transitionDone: "تم إرسال طلب الانتقال",
    arabic: "العربية",
    english: "English",
    lemma: "اللفظ",
    field: "حقل المطابقة",
    score: "الترتيب",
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
    sourceHint: "Enter source metadata and add a short attestation excerpt.",
    queue: "Review queue",
    loadQueue: "Load review queue",
    sourcePublicId: "Source public ID",
    sourceTitle: "Source title",
    sourceType: "Source type",
    rightsStatus: "Rights status",
    licenseName: "License or permission reference",
    createSource: "Create source",
    attestationPublicId: "Attestation public ID",
    attestationSourceId: "Internal source ID",
    attestationText: "Attestation excerpt",
    locator: "Attestation locator",
    createAttestation: "Add attestation",
    searchError: "Search failed",
    detailError: "Could not load entry",
    transitionDone: "Transition request submitted",
    arabic: "العربية",
    english: "English",
    lemma: "Lemma",
    field: "Matched field",
    score: "Score",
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
  const [reviewQueue, setReviewQueue] = useState<ReviewQueueItem[]>([]);
  const [sourcePublicId, setSourcePublicId] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceType, setSourceType] = useState("book");
  const [rightsStatus, setRightsStatus] = useState("unknown");
  const [licenseName, setLicenseName] = useState("");
  const [createdSourceId, setCreatedSourceId] = useState("");
  const [attestationPublicId, setAttestationPublicId] = useState("");
  const [attestationSourceId, setAttestationSourceId] = useState("");
  const [attestationText, setAttestationText] = useState("");
  const [attestationLocator, setAttestationLocator] = useState("");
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


  async function loadReviewQueue() {
    if (!api) return;
    setBusy(true);
    setError("");
    try {
      const response = await api.getReviewQueue();
      setReviewQueue(response.entries);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review queue failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitSource() {
    if (!api) return;
    setBusy(true);
    setError("");
    try {
      const created = await api.createSource({
        publicId: sourcePublicId,
        sourceType,
        title: sourceTitle,
        rightsStatus,
        ...(licenseName ? { licenseName } : {}),
      });
      setCreatedSourceId(created.id);
      setAttestationSourceId(created.id);
      setMessage("Source created");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Source creation failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitAttestation() {
    if (!api) return;
    setBusy(true);
    setError("");
    try {
      await api.createAttestation({
        publicId: attestationPublicId,
        sourceId: attestationSourceId,
        originalText: attestationText,
        locator: attestationLocator,
      });
      setMessage("Attestation created");
      setAttestationText("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attestation creation failed");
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
                          <SelectItem value="under_arbitration" text="Under arbitration" />
                          <SelectItem value="approved" text="Approved" />
                          <SelectItem value="published" text="Published" />
                          <SelectItem value="rejected" text="Rejected" />
                          <SelectItem value="deprecated" text="Deprecated" />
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
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                    <h3>{t.queue}</h3>
                    <Button kind="secondary" size="sm" disabled={busy || !auth} onClick={() => void loadReviewQueue()}>{t.loadQueue}</Button>
                  </div>
                  {reviewQueue.length > 0 && (
                    <Table size="lg" aria-label={t.queue}>
                      <TableHead><TableRow>
                        <TableHeader>{t.lemma}</TableHeader>
                        <TableHeader>{t.status}</TableHeader>
                        <TableHeader>{t.version}</TableHeader>
                        <TableHeader />
                      </TableRow></TableHead>
                      <TableBody>{reviewQueue.map((item) => (
                        <TableRow key={item.public_id}>
                          <TableCell>{item.lemma}</TableCell>
                          <TableCell>{item.editorial_status}</TableCell>
                          <TableCell>{item.version_no}</TableCell>
                          <TableCell><Button kind="ghost" size="sm" onClick={() => void openEntry(item.public_id)}>{item.public_id}</Button></TableCell>
                        </TableRow>
                      ))}</TableBody>
                    </Table>
                  )}
                </Layer>
              </div>
              <div className="acl-entry-detail">
                <Layer>
                  <h3>{t.sourcePanel}</h3>
                  <p>{t.sourceHint}</p>
                  <Grid>
                    <Column sm={4} md={4} lg={4}>
                      <TextInput id="acl-source-public-id" labelText={t.sourcePublicId} value={sourcePublicId} onChange={(event) => setSourcePublicId(event.currentTarget.value)} />
                    </Column>
                    <Column sm={4} md={4} lg={4}>
                      <TextInput id="acl-source-title" labelText={t.sourceTitle} value={sourceTitle} onChange={(event) => setSourceTitle(event.currentTarget.value)} />
                    </Column>
                    <Column sm={4} md={4} lg={4}>
                      <Select id="acl-source-type" labelText={t.sourceType} value={sourceType} onChange={(event) => setSourceType(event.currentTarget.value)}>
                        <SelectItem value="book" text="Book" />
                        <SelectItem value="journal" text="Journal" />
                        <SelectItem value="corpus" text="Corpus" />
                        <SelectItem value="website" text="Website" />
                        <SelectItem value="manuscript" text="Manuscript" />
                        <SelectItem value="archive" text="Archive" />
                        <SelectItem value="other" text="Other" />
                      </Select>
                    </Column>
                    <Column sm={4} md={4} lg={4}>
                      <Select id="acl-rights-status" labelText={t.rightsStatus} value={rightsStatus} onChange={(event) => setRightsStatus(event.currentTarget.value)}>
                        <SelectItem value="unknown" text="Unknown" />
                        <SelectItem value="public_domain" text="Public domain" />
                        <SelectItem value="open_license" text="Open license" />
                        <SelectItem value="permission_granted" text="Permission granted" />
                        <SelectItem value="restricted" text="Restricted" />
                      </Select>
                    </Column>
                    <Column sm={4} md={4} lg={4}>
                      <TextInput id="acl-license-name" labelText={t.licenseName} value={licenseName} onChange={(event) => setLicenseName(event.currentTarget.value)} />
                    </Column>
                  </Grid>
                  <div className="acl-entry-actions">
                    <Button kind="primary" disabled={busy || !auth || !sourcePublicId.trim() || !sourceTitle.trim() || ((rightsStatus === "open_license" || rightsStatus === "permission_granted") && !licenseName.trim())} onClick={() => void submitSource()}>{t.createSource}</Button>
                    {createdSourceId && <Tag type="green">{createdSourceId}</Tag>}
                  </div>
                  <h4>{t.createAttestation}</h4>
                  <Grid>
                    <Column sm={4} md={4} lg={4}>
                      <TextInput id="acl-attestation-public-id" labelText={t.attestationPublicId} value={attestationPublicId} onChange={(event) => setAttestationPublicId(event.currentTarget.value)} />
                    </Column>
                    <Column sm={4} md={4} lg={4}>
                      <TextInput id="acl-attestation-source-id" labelText={t.attestationSourceId} value={attestationSourceId} onChange={(event) => setAttestationSourceId(event.currentTarget.value)} />
                    </Column>
                    <Column sm={4} md={4} lg={4}>
                      <TextInput id="acl-attestation-locator" labelText={t.locator} value={attestationLocator} onChange={(event) => setAttestationLocator(event.currentTarget.value)} />
                    </Column>
                    <Column sm={4} md={8} lg={8}>
                      <TextArea id="acl-attestation-text" labelText={t.attestationText} value={attestationText} onChange={(event) => setAttestationText(event.currentTarget.value)} rows={3} />
                    </Column>
                  </Grid>
                  <div className="acl-entry-actions">
                    <Button kind="secondary" disabled={busy || !auth || !attestationPublicId.trim() || !attestationSourceId.trim() || !attestationText.trim() || !attestationLocator.trim()} onClick={() => void submitAttestation()}>{t.createAttestation}</Button>
                  </div>
                </Layer>
              </div>
            </Column>
          </Grid>
        </Content>
      </div>
    </Theme>
  );
}
