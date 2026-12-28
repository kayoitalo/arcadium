"use client";

import { privateFetch } from "@/lib/http/private-fetch";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { describeRefresh } from "@/components/ai/refresh-report";
import { Aviso } from "@/components/amigo/aviso";
import { Fala, Resposta, Respostas } from "@/components/amigo/fala";
import styles from "./ajustes.module.css";
import { DiscoveryHealth } from "./discovery-health";
import { FichaDoCaderno } from "./ficha";
import { Convites } from "./convites";

interface SyncForm {
  username: string;
}

interface SyncStatus {
  /** De onde vem o histórico: o Last.fm até 1º/dez/2026, o ListenBrainz quando configurado. */
  provider?: "lastfm" | "listenbrainz";
  connection: { username: string; status: string; lastSyncedAt: string | null } | null;
  latestRun: {
    status: string;
    fetchedCount: number;
    insertedCount: number;
    duplicateCount: number;
    errorMessage: string | null;
    startedAt: string;
    finishedAt: string | null;
  } | null;
}

interface SpotifyStatus {
  configured: boolean;
  connected: boolean;
  displayName?: string;
  reason?: string;
  /** Conectado de antes das Curtidas: falta a permissão de ler a biblioteca. */
  libraryMissing?: boolean;
  classicMissing?: boolean;
  /** Até quando a autorização vale. */
  validUntil?: string;
}

interface RepeatedPlays { total: number; repeated: number; months: Array<{ month: string; plays: number }> }

const monthOf = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
/** Perto de vencer: 30 dias. */
const endsSoon = (validUntil?: string) => Boolean(validUntil) && Date.parse(validUntil!) - Date.now() <= 30 * 86_400_000;

interface EnrichmentCoverage {
  totalArtists: number;
  resolvedCount: number;
  percentage: number;
  totalCanonicalAlbums: number;
  albumsWithCover: number;
  albumsWithoutCover: number;
  pendingCoverLookup: number;
  coverPercentage: number;
  albumsInCatalog: number;
  pendingCatalogLookup: number;
  totalTracks: number;
  tracksWithDuration: number;
  durationPercentage: number;
}

type AddressAs = "masculino" | "feminino" | "neutro";

const ADDRESS_OPTIONS: Array<{ value: AddressAs; label: string; sample: string }> = [
  { value: "masculino", label: "mano", sample: "“Caraca, mano, 22 vezes o mesmo disco?”" },
  { value: "feminino", label: "mina", sample: "“Caraca, amiga, 22 vezes o mesmo disco?”" },
  { value: "neutro", label: "sem apelido", sample: "“Caraca, 22 vezes o mesmo disco?”" },
];

const count = (value: number) => value.toLocaleString("pt-BR");

type Tab = "conta" | "conexoes" | "visitas" | "dados" | "bastidores";
/** Preferência, fontes, dados e manutenção: cada coisa na sua aba, a manutenção por último. */
const TABS: Array<[Tab, string]> = [["conta", "Conta"], ["conexoes", "Conexões"], ["visitas", "Convites"], ["dados", "Teus dados"], ["bastidores", "Bastidores"]];
const isTab = (value: string | null): value is Tab => TABS.some(([id]) => id === value);

function Secao({ title, state, stateKind, children }: { title: string; state?: ReactNode; stateKind?: "erro"; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2 className={styles.title}>
        {title}
        {state && (
          <span className={styles.state} data-kind={stateKind}>
            {" "}
            · {state}
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}

function Numeros({ items }: { items: Array<[string, string]> }) {
  return (
    <dl className={styles.figures}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Os bastidores: de onde vem cada número, o que fica guardado e para onde
 * as descobertas podem ir. Tudo em texto, uma seção por assunto, com as
 * ações como respostas — e o jeito de ele falar contigo como pergunta dele.
 */
export function Ajustes() {
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const busy = activeAction !== null;
  const [loads, setLoads] = useState<Record<string, "loading" | "ready" | "error">>({ sync: "loading", coverage: "loading", spotify: "loading", preferences: "loading" });
  const [message, setMessage] = useState<{ text: string; kind?: "erro" } | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [coverage, setCoverage] = useState<EnrichmentCoverage | null>(null);
  const [spotify, setSpotify] = useState<SpotifyStatus | null>(null);
  /** O que a conferência das cópias achou; null antes de conferir. */
  const [repeated, setRepeated] = useState<RepeatedPlays | null>(null);
  const [addressAs, setAddressAs] = useState<AddressAs | null>(null);
  const addressSaving = useRef(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const searchParams = useSearchParams();
  // a aba vem do endereço; a volta do Spotify abre direto nas conexões
  const [tab, setTab] = useState<Tab>(() => {
    const asked = searchParams.get("aba");
    return isTab(asked) ? asked : searchParams.get("spotify") ? "conexoes" : "conta";
  });
  const chooseTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", `/settings?aba=${next}`);
  };

  const loadJson = useCallback(async <T,>(url: string, apply: (payload: T) => void, key: string) => {
    setLoads((current) => ({ ...current, [key]: "loading" }));
    try {
      const response = await privateFetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("Falha ao consultar");
      apply((await response.json()) as T);
      setLoads((current) => ({ ...current, [key]: "ready" }));
    } catch (cause) {
      setLoads((current) => ({ ...current, [key]: "error" }));
      console.error(`Failed to load ${url}`, cause);
    }
  }, []);

  const loadSyncStatus = useCallback(() => loadJson<SyncStatus>("/api/sync", setSyncStatus, "sync"), [loadJson]);
  const loadCoverage = useCallback(
    () => loadJson<{ data: EnrichmentCoverage }>("/api/enrichment", (payload) => setCoverage(payload.data), "coverage"),
    [loadJson],
  );
  const loadSpotify = useCallback(() => loadJson<SpotifyStatus>("/api/spotify/connect", setSpotify, "spotify"), [loadJson]);

  useEffect(() => {
    void loadSyncStatus();
    void loadCoverage();
    void loadSpotify();
    void loadJson<{ addressAs: AddressAs }>("/api/user/preferences", (payload) => setAddressAs(payload.addressAs), "preferences");
  }, [loadCoverage, loadJson, loadSpotify, loadSyncStatus]);

  // o callback do Spotify devolve o resultado na barra de endereço
  useEffect(() => {
    const outcome = searchParams.get("spotify");
    if (!outcome) return;
    if (outcome === "conectado") setMessage({ text: `Spotify conectado como ${searchParams.get("conta") ?? "tua conta"}.` });
    else if (outcome === "cancelado") setMessage({ text: "Você cancelou a autorização no Spotify.", kind: "erro" });
    else if (outcome === "estado-invalido")
      setMessage({ text: "A autorização não confere com este navegador. Tenta conectar de novo.", kind: "erro" });
    else setMessage({ text: "Não deu pra concluir a conexão com o Spotify.", kind: "erro" });
    void loadSpotify();
    window.history.replaceState(null, "", "/settings?aba=conexoes");
  }, [searchParams, loadSpotify]);

  /** A troca vale para as próximas leituras; as já escritas continuam como estão. */
  const chooseAddress = (next: AddressAs) => {
    if (addressSaving.current) return;
    addressSaving.current = true;
    setSavingAddress(true);
    const previous = addressAs;
    setAddressAs(next);
    void privateFetch("/api/user/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addressAs: next }),
    }).then((response) => {
      if (!response.ok) {
        setAddressAs(previous);
        setMessage({ text: "Não deu pra salvar o jeito de falar.", kind: "erro" });
      }
    }).catch(() => {
      setAddressAs(previous);
      setMessage({ text: "A conexão falhou. Não consegui salvar o jeito de falar.", kind: "erro" });
    }).finally(() => {
      addressSaving.current = false;
      setSavingAddress(false);
    });
  };

  const run = async (action: string, task: () => Promise<string>) => {
    if (busy) return;
    setActiveAction(action);
    setMessage(null);
    try {
      setMessage({ text: await task() });
    } catch (cause) {
      setMessage({ text: cause instanceof Error ? cause.message : "Algo deu errado.", kind: "erro" });
    } finally {
      setActiveAction(null);
    }
  };

  const post = async (url: string, body?: object) => {
    const response = await privateFetch(url, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "Algo deu errado.");
    return payload;
  };

  const {
    register,
    handleSubmit,
    setValue,
    getFieldState,
    formState: { errors, isValid },
  } = useForm<SyncForm>({ mode: "onChange" });

  useEffect(() => {
    const username = syncStatus?.connection?.username;
    if (username && !getFieldState("username").isDirty) setValue("username", username, { shouldValidate: true });
  }, [syncStatus?.connection?.username, setValue, getFieldState]);

  const onSubmit = (data: SyncForm) =>
    run("sync", async () => {
      const payload = await post("/api/sync", { username: data.username.trim() });
      await loadSyncStatus();
      return `Pronto: ${count(payload.sync.inserted)} audições novas.`;
    });

  const enrichArtists = () =>
    run("artists", async () => {
      const payload = await post("/api/enrichment");
      setCoverage(payload.data.coverage);
      return `Pronto: ${payload.data.summary.resolved} artistas e ${payload.data.summary.coversResolved} capas a mais.`;
    });

  const repairCovers = () =>
    run("covers", async () => {
      const payload = await post("/api/enrichment", { action: "covers", batchSize: 20 });
      setCoverage(payload.data.coverage);
      return `${payload.data.covers.resolved} capas novas encontradas.`;
    });

  /** Duas chamadas por disco no ritmo da Apple: o lote é pequeno de propósito, um clique de cada vez. */
  const fetchCatalog = () =>
    run("catalog", async () => {
      const payload = await post("/api/enrichment", { action: "catalog", batchSize: 8 });
      setCoverage(payload.data.coverage);
      const { matched, missing, tracksUpdated } = payload.data.catalog;
      return `${matched} discos encontrados, ${missing} sem correspondência e ${tracksUpdated} faixas com duração e prévia.`;
    });

  /**
   * O mesmo endpoint do cron. Ele aceita a chamada de dentro da página
   * (same-origin) justamente para não precisar do segredo no navegador —
   * e gera no máximo um pacote por clique, como o cron.
   */
  const writeTexts = () =>
    run("ai", async () => {
      const payload = await post("/api/ai/refresh");
      return describeRefresh(payload.report);
    });

  const connectSpotify = () =>
    run("connect", async () => {
      const payload = await post("/api/spotify/connect");
      window.location.href = payload.authorizeUrl;
      return "Abrindo o Spotify…";
    });

  const disconnectSpotify = () =>
    run("disconnect", async () => {
      const response = await privateFetch("/api/spotify/connect", { method: "DELETE" });
      if (!response.ok) throw new Error("Não deu pra desconectar.");
      await loadSpotify();
      return "Spotify desconectado.";
    });

  const checkRepeated = () =>
    run("repeated", async () => {
      const response = await privateFetch("/api/history/repeated", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Não deu pra conferir.");
      setRepeated(payload);
      return payload.repeated > 0 ? `Achei ${count(payload.repeated)} em dobro. Nada saiu ainda.` : "Nenhuma audição em dobro.";
    });

  const removeRepeated = () => {
    if (!repeated || !confirm(`Tirar ${count(repeated.repeated)} cópias do histórico? A tocada de cada uma fica. Isso não pode ser desfeito.`)) return;
    void run("removeRepeated", async () => {
      const response = await privateFetch("/api/history/repeated", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expected: repeated.repeated }) });
      const payload = await response.json();
      setRepeated(null);
      if (!response.ok) throw new Error(payload.error ?? "Não deu pra tirar as cópias.");
      return `Pronto: ${count(payload.removed)} cópias a menos.`;
    });
  };

  const eraseEverything = () => {
    if (!confirm("Apagar as reproduções e desconectar as fontes? Buscas, respostas, coleção e leituras salvas permanecem. Isso não pode ser desfeito.")) return;
    void run("erase", async () => {
      const response = await privateFetch("/api/user/data", { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Não deu pra apagar os dados.");
      return payload.message;
    });
  };

  const connected = syncStatus?.connection;
  const syncError = syncStatus?.latestRun?.errorMessage;
  const fromListenBrainz = syncStatus?.provider === "listenbrainz";
  const sample = ADDRESS_OPTIONS.find((option) => option.value === addressAs)?.sample;
  const actionLabels: Record<string, string> = {
    sync: "Buscando novas audições no Last.fm…", artists: "Buscando informações dos artistas…",
    covers: "Procurando as capas que faltam…", catalog: "Consultando os discos no catálogo…",
    ai: "Escrevendo uma leitura nova. Pode levar até um minuto…", connect: "Abrindo o Spotify…",
    disconnect: "Desconectando o Spotify…", erase: "Apagando teu histórico…",
    repeated: "Conferindo o histórico inteiro…", removeRepeated: "Tirando as cópias…",
  };

  return (
    <div className={styles.page}>
      <Aviso
        compact
        headline="Daqui eu tiro tudo que te conto."
        narrative="De onde vem cada número, o que fica guardado aqui e pra onde as descobertas podem ir."
      />

      {(message || activeAction) && (
        <p role={message?.kind === "erro" ? "alert" : "status"} className={styles.status} data-kind={message?.kind}>
          {activeAction ? actionLabels[activeAction] : message?.text}
        </p>
      )}

      {Object.values(loads).includes("error") && (
        <div className={styles.loadError} role="alert">
          <p>Não consegui consultar todos os ajustes. Isso não quer dizer que as conexões foram desfeitas.</p>
          <Resposta onClick={() => {
            void loadSyncStatus(); void loadCoverage(); void loadSpotify();
            void loadJson<{ addressAs: AddressAs }>("/api/user/preferences", (payload) => setAddressAs(payload.addressAs), "preferences");
          }}>tentar carregar de novo</Resposta>
        </div>
      )}

      <div role="tablist" aria-label="Partes dos ajustes" className={styles.tabs}>
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`aba-${id}`} aria-selected={tab === id} aria-controls={`painel-${id}`} onClick={() => chooseTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "conta" && <div role="tabpanel" id="painel-conta" aria-labelledby="aba-conta" className={styles.panel}>
        <Secao title="a ficha do caderno">
          <FichaDoCaderno sync={syncStatus ? {
            source: syncStatus.provider === "listenbrainz" ? "ListenBrainz" : "Last.fm",
            username: syncStatus.connection?.username ?? null,
            // a busca de verdade é a última rodada; lastSyncedAt é a hora da última música trazida
            lastSyncedAt: syncStatus.latestRun?.finishedAt ?? syncStatus.latestRun?.startedAt ?? null,
            failed: Boolean(syncStatus.latestRun?.errorMessage) || syncStatus.latestRun?.status === "FAILED",
          } : null} />
        </Secao>
        <Secao title="como eu falo contigo">
          <p className={styles.hint}>Escolhe como eu te chamo. Vale a partir da próxima leitura que eu escrever.</p>
          <ul className={styles.choices} role="group" aria-label="Como ele te chama">
            {ADDRESS_OPTIONS.map((option) => (
              <li key={option.value}>
                <button type="button" disabled={savingAddress} aria-pressed={addressAs === option.value} onClick={() => chooseAddress(option.value)}>
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
          {sample && <p className={styles.sample}>{sample}</p>}
        </Secao>
      </div>}

      {tab === "conexoes" && <div role="tabpanel" id="painel-conexoes" aria-labelledby="aba-conexoes" className={styles.panel}>
        <Secao
          title={fromListenBrainz ? "o teu ListenBrainz" : "o teu Last.fm"}
          state={loads.sync === "loading" ? "consultando…" : loads.sync === "error" ? "não consegui consultar" : syncError ? "a última busca falhou" : connected ? connected.username : "não conectado"}
          stateKind={syncError ? "erro" : undefined}
        >
          <p className={styles.hint}>{fromListenBrainz
            ? "De onde vem o teu histórico desde 1º de dezembro, quando o Last.fm passou a cobrar Pro pra entregar. O Spotify manda pra lá o que tu ouve, e essa ligação também vence a cada 6 meses: quando nada novo chegar, confere ela lá. A busca roda sozinha de hora em hora, mas dá pra forçar agora."
            : "De onde vem o teu histórico. A busca roda sozinha de hora em hora, mas dá pra forçar agora."}</p>
          <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
            <label className={styles.field}>
              <span>teu usuário</span>
              {/* no ListenBrainz o usuário vem da configuração do servidor: só mostra */}
              <input type="text" {...register("username", { required: "Me diz o usuário" })} placeholder={connected?.username ?? "usuário"} readOnly={fromListenBrainz} />
              {errors.username && <em className={styles.fieldError}>{errors.username.message}</em>}
            </label>
            <Respostas inline label={fromListenBrainz ? "ListenBrainz" : "Last.fm"}>
              <Resposta submit disabled={busy || !isValid}>
                {activeAction === "sync" ? "buscando…" : "buscar agora"}
              </Resposta>
            </Respostas>
          </form>
          {connected && (
            <Numeros
              items={[
                ["última busca", syncStatus?.latestRun ? new Date(syncStatus.latestRun.finishedAt ?? syncStatus.latestRun.startedAt).toLocaleString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "nunca"],
                ["última música trazida", connected.lastSyncedAt ? new Date(connected.lastSyncedAt).toLocaleString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "nenhuma"],
                ["audições novas nela", count(syncStatus?.latestRun?.insertedCount ?? 0)],
              ]}
            />
          )}
          {syncError && <p className={styles.fieldError}>{syncError}</p>}
        </Secao>

        <Secao title="spotify" state={loads.spotify === "loading" ? "consultando…" : loads.spotify === "error" ? "não consegui consultar" : spotify?.connected ? `Spotify · ${spotify.displayName}` : "não conectado"}>
          <p className={styles.hint}>
            O que você separar em “pra ouvir depois” pode virar playlist. Conectado, ela nasce direto na tua conta; sem
            conectar, você leva links e um arquivo .m3u.
          </p>
          <p className={styles.small}>
            A permissão pedida cria playlists e lê tuas Curtidas, que viram ponto de partida do Descobrir. No Clássico,
            o que tocou lá conta o disco do dia, e dá pra tocar e guardar o disco sem sair da folha. Nada de lá entra
            nas tuas estatísticas nem no que eu escrevo.
          </p>
          {spotify?.connected && (spotify.libraryMissing || spotify.classicMissing) && (
            <p className={styles.hint}>
              {spotify.libraryMissing
                ? "Tua conexão é de antes das Curtidas e do Clássico. Reconecta pra eu poder partir delas no Descobrir e contar o disco do dia."
                : "Tua conexão é de antes do Clássico. Reconecta pra ele contar o disco do dia pelo Spotify."}
            </p>
          )}
          {spotify?.connected && spotify.validUntil && (
            <p className={endsSoon(spotify.validUntil) ? styles.hint : styles.small}>
              O Spotify pede pra autorizar de novo a cada 6 meses. A tua ligação vale até {new Date(spotify.validUntil).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}.
            </p>
          )}
          {spotify && !spotify.configured && <p className={styles.small}>{spotify.reason}</p>}
          {spotify?.configured && (
            <Respostas inline label="Spotify">
              {spotify.connected ? (
                <>
                  {(spotify.libraryMissing || spotify.classicMissing || endsSoon(spotify.validUntil)) && (
                    <Resposta onClick={connectSpotify} disabled={busy}>
                      reconectar
                    </Resposta>
                  )}
                  <Resposta onClick={disconnectSpotify} disabled={busy}>
                    desconectar
                  </Resposta>
                </>
              ) : (
                <Resposta onClick={connectSpotify} disabled={busy}>
                  conectar Spotify
                </Resposta>
              )}
            </Respostas>
          )}
        </Secao>
      </div>}

      {tab === "visitas" && <div role="tabpanel" id="painel-visitas" aria-labelledby="aba-visitas" className={styles.panel}>
        <Secao title="convites">
          <Convites />
        </Secao>
      </div>}

      {tab === "dados" && <div role="tabpanel" id="painel-dados" aria-labelledby="aba-dados" className={styles.panel}>
        <Secao title="teus dados">
          <p className={styles.hint}>A cópia do histórico traz até 5.000 reproduções recentes. Nos caminhos, você consulta e baixa recortes de buscas e respostas; o que ficou pra depois tem sua própria cópia.</p>
          <Respostas inline label="Dados">
            <Resposta href="/api/user/data" download>
              baixar histórico de reprodução
            </Resposta>
            <Resposta href="/discovery/memory">abrir os caminhos</Resposta>
            <Resposta href="/discovery/collection">abrir o que ficou pra depois</Resposta>
          </Respostas>
        </Secao>
        <Secao title="audições em dobro">
          <p className={styles.hint}>
            {repeated === null
              ? "Quando dois serviços mandam a mesma escuta pro ListenBrainz, cada música entra duas vezes. As novas eu já junto; aqui dá pra conferir as antigas."
              : repeated.repeated === 0
                ? `Conferi ${count(repeated.total)} audições e nenhuma está em dobro.`
                : `Das ${count(repeated.total)} audições, ${count(repeated.repeated)} são cópia de outra. Tirando, a música continua contada uma vez, na hora em que começou.`}
          </p>
          {repeated && repeated.repeated > 0 && <Numeros items={repeated.months.slice(0, 6).map(({ month, plays }) => [monthOf(month), count(plays)])} />}
          <Respostas inline label="Audições em dobro">
            {repeated && repeated.repeated > 0 ? (
              <>
                <Resposta href="/api/history/repeated?download=1" download>baixar a lista antes</Resposta>
                <Resposta onClick={removeRepeated} disabled={busy}>tirar as {count(repeated.repeated)} cópias</Resposta>
              </>
            ) : (
              <Resposta onClick={checkRepeated} disabled={busy}>conferir</Resposta>
            )}
          </Respostas>
        </Secao>
        {/* a única ação sem volta mora separada, longe das que só baixam ou abrem */}
        <section className={styles.dangerZone} aria-label="Apagar">
          <h2 className={styles.title}>apagar reproduções e conexões</h2>
          <p className={styles.hint}>Tira o histórico e desconecta Last.fm e Spotify. Buscas, respostas, coleção e leituras salvas ficam. Não dá pra desfazer.</p>
          <button type="button" className={styles.danger} onClick={eraseEverything} disabled={busy}>
            apagar…
          </button>
        </section>
      </div>}

      {tab === "bastidores" && <div role="tabpanel" id="painel-bastidores" aria-labelledby="aba-bastidores" className={styles.panel}>
        {coverage && (
          <section className={styles.lead} aria-label="Capas e catálogo">
            <Fala level={2} headline={`Achei no catálogo ${count(coverage.albumsInCatalog)} dos teus ${count(coverage.totalCanonicalAlbums)} discos.`}
              narrative="Sem ele, o disco aparece com a etiqueta no lugar da capa e sem trecho. Cada consulta traz mais oito, começando pelos que você mais ouviu no último mês." />
            <Respostas inline label="Catálogo">
              <Resposta onClick={fetchCatalog} disabled={busy} primary>
                {activeAction === "catalog" ? "consultando…" : "procura mais oito"}
              </Resposta>
            </Respostas>
          </section>
        )}
        <div className={styles.columns}>
          <Secao title="os artistas e os discos">
            <p className={styles.hint}>
              País, gênero, ano e capa do que você mais ouve. O MusicBrainz aceita uma consulta por segundo, então vai aos poucos.
            </p>
            <Respostas inline label="Artistas e capas">
              <Resposta onClick={enrichArtists} disabled={busy}>
                {activeAction === "artists" ? "buscando artistas…" : "buscar artistas"}
              </Resposta>
              <Resposta onClick={repairCovers} disabled={busy}>
                {activeAction === "covers" ? "procurando capas…" : "procurar capas"}
              </Resposta>
            </Respostas>
            {coverage && (
              <Numeros
                items={[
                  ["artistas com informação", `${coverage.percentage}%`],
                  ["discos com capa", `${coverage.coverPercentage}%`],
                  ["faixas com duração", `${coverage.durationPercentage}%`],
                ]}
              />
            )}
          </Secao>
          <Secao title="o que eu escrevo">
            <p className={styles.hint}>
              Eu escrevo as leituras de cada período de uma vez e reaproveito por horas; depois de cada busca no Last.fm eu
              refaço o que envelheceu. Um clique escreve o período mais atrasado e leva de 20 a 60 segundos.
            </p>
            <Respostas inline label="Leituras">
              <Resposta onClick={writeTexts} disabled={busy}>
                {activeAction === "ai" ? "escrevendo…" : "escreve agora"}
              </Resposta>
            </Respostas>
          </Secao>
        </div>
        <DiscoveryHealth />
      </div>}
    </div>
  );
}

