"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import styles from "./jarvis.module.css";
import {
  demoJarvisState,
  type JarvisAgent,
  type JarvisProject,
  type JarvisState,
  type JarvisTask,
  type TaskState,
} from "./jarvisState";

const stateLabel: Record<JarvisAgent["state"],string> = {
  running:"RUNNING",
  ready:"READY",
  blocked:"BLOCKED",
  review:"REVIEW",
  training:"TRAINING",
  unknown:"UNKNOWN"
};

const taskLabel: Record<TaskState,string> = {
  live:"LIVE NOW",
  next:"NEXT",
  queued:"QUEUED",
  review:"IN REVIEW",
  founder:"NEEDS FOUNDER",
  blocked:"BLOCKED",
  done:"DONE"
};

// Diagnostics are a fixed allowlist of nonsecret remediation hints. The API's
// arbitrary reason text is never rendered into the Founder portal.
const unavailableHints: Record<string, string> = {
  mirror_stale_or_clock_invalid: "The last signed Preview snapshot has expired or has an invalid clock. A separately approved fresh mirror publication or reviewed continuity service is required.",
  mirror_blob_missing: "The configured private mirror has no accepted snapshot. Check the approved publisher and store binding; do not enable demo/live fallback.",
  mirror_blob_read_failed: "The private mirror could not be read. Check the Vercel Blob connection and permitted OIDC binding before retrying.",
  invalid_mirror_contract: "The snapshot did not pass its trusted schema or authority checks. An independently reviewed producer repair is required.",
  mirror_store_configuration_incomplete: "The deployed Preview mirror-store configuration is incomplete. Verify the approved branch-scoped bindings.",
  mirror_configuration_conflict: "Conflicting mirror configuration modes are present. Verify the approved Preview configuration.",
  mirror_configuration_incomplete: "The remote mirror configuration is incomplete. Verify its approved Preview bindings.",
  jarvis_mirror_not_configured: "No signed mirror source is configured on this deployment.",
  mirror_fetch_failed: "The remote mirror endpoint could not be reached. Check the network and protected source health.",
  founder_auth_not_active: "Founder authentication is not active. Production read-model access remains gated.",
  founder_session_required: "Founder session required. Authenticate through the approved portal login.",
};

function unavailableHint(reason: unknown, status?: number): string {
  if (status === 401) return unavailableHints.founder_session_required;
  return typeof reason === "string" && Object.prototype.hasOwnProperty.call(unavailableHints, reason)
    ? unavailableHints[reason]
    : "The read-model API failed or rejected its mirror. Inspect the protected /api/jarvis/state response for the exact nonsecret reason.";
}


// Reuse the mobile lab's push-to-talk interaction, but require on-device
// recognition and an explicitly local synthesis voice. No remote speech fallback.
type LocalRecognition = {
  processLocally?: boolean;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};
type VoiceWindow = Window & {
  SpeechRecognition?: new () => LocalRecognition;
  webkitSpeechRecognition?: new () => LocalRecognition;
};

function useFounderVoice(setQuery: (value: string) => void) {
  const recognition = useRef<LocalRecognition | null>(null);
  const spoken = useRef<SpeechSynthesisUtterance | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [status, setStatus] = useState("On-device voice only. Dictate, review, then Ask. No commands are executed.");

  const stopVoice = useCallback(() => {
    const previous = recognition.current;
    recognition.current = null;
    if (previous) { try { previous.abort(); } catch { /* already stopped */ } }
    const hadSpeech = spoken.current !== null;
    spoken.current = null;
    if (hadSpeech && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setListening(false);
    setSpeaking(false);
  }, []);

  useEffect(() => {
    const hidden = () => {
      if (document.hidden) {
        stopVoice();
        setStatus("Voice stopped because the page is hidden.");
      }
    };
    const leaving = () => stopVoice();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      stopVoice();
    };
  }, [stopVoice]);

  function dictate() {
    stopVoice();
    if (!window.isSecureContext) {
      setStatus("Microphone requires a secure browser context. Type your question instead.");
      return;
    }
    const browser = window as VoiceWindow;
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognition) {
      setStatus("This browser has no supported on-device dictation. Type your question instead.");
      return;
    }
    try {
      const session = new Recognition();
      if (!("processLocally" in session)) {
        setStatus("On-device dictation is unavailable. Cloud recognition is disabled; type your question instead.");
        return;
      }
      session.processLocally = true;
      if (session.processLocally !== true) {
        setStatus("Could not require local recognition. Type your question instead.");
        return;
      }
      session.lang = "en-CA";
      session.continuous = false;
      session.interimResults = false;
      recognition.current = session;
      session.onresult = event => {
        if (recognition.current !== session) return;
        const transcript = event.results?.[0]?.[0]?.transcript;
        stopVoice();
        if (typeof transcript === "string" && transcript.trim()) {
          setQuery(transcript.trim().slice(0, 1500));
          setStatus("Dictation captured. Review the Ask field before sending.");
        } else {
          setStatus("No usable dictation captured. Type or try again.");
        }
      };
      session.onerror = () => {
        if (recognition.current !== session) return;
        stopVoice();
        setStatus("Local dictation unavailable or denied. Check microphone permission and the local language pack, or type your question.");
      };
      session.onend = () => {
        if (recognition.current !== session) return;
        recognition.current = null;
        setListening(false);
        setStatus("Dictation ended. Type or try again.");
      };
      setListening(true);
      setStatus("Listening on-device. Stop anytime; text is never submitted automatically.");
      session.start();
    } catch {
      stopVoice();
      setStatus("Unable to start local dictation. Type your question instead.");
    }
  }

  function readReply(answer: string) {
    stopVoice();
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setStatus("Spoken replies are unavailable on this browser.");
      return;
    }
    try {
      const voice = window.speechSynthesis.getVoices().find(candidate =>
        candidate.localService === true && /^en(?:-|$)/i.test(candidate.lang)
      );
      if (!voice) {
        setStatus("No local English speech voice is available. Cloud speech is disabled.");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(answer.slice(0, 1500));
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 1;
      spoken.current = utterance;
      utterance.onend = () => {
        if (spoken.current !== utterance) return;
        spoken.current = null;
        setSpeaking(false);
        setStatus("Spoken reply finished.");
      };
      utterance.onerror = () => {
        if (spoken.current !== utterance) return;
        stopVoice();
        setStatus("Local spoken reply failed. Read the text instead.");
      };
      setSpeaking(true);
      setStatus("Reading the displayed reply with a local speech voice.");
      window.speechSynthesis.speak(utterance);
    } catch {
      stopVoice();
      setStatus("Local spoken reply failed. Read the text instead.");
    }
  }
  function stop() {
    stopVoice();
    setStatus("Voice stopped. No action was executed.");
  }
  return { dictate, readReply, stop, stopVoice, listening, speaking, status };
}

function FounderVoiceControls({ voice, answer, surface }: {
  voice: ReturnType<typeof useFounderVoice>;
  answer: string;
  surface: "desktop" | "mobile";
}) {
  return <div className={styles.voicePanel} data-testid={surface + "-voice"}>
    <div className={styles.voiceButtons}>
      <button type="button" onClick={voice.dictate} disabled={voice.listening || voice.speaking} aria-pressed={voice.listening}>Dictate locally</button>
      <button type="button" onClick={() => voice.readReply(answer)} disabled={voice.listening || voice.speaking}>Read reply aloud</button>
      <button type="button" onClick={voice.stop} disabled={!voice.listening && !voice.speaking}>Stop voice</button>
    </div>
    <p role="status">{voice.status}</p>
  </div>;
}


const LOCAL_CONVERSATION_ORIGIN = "http://127.0.0.1:3100";
const LOCAL_CONVERSATION_PATH = "/api/jarvis/local-chat";

function useLocalConversation(setAnswer: (text: string) => void, clearQuery: (text: string) => void) {
  const [available, setAvailable] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const cancel = useCallback(() => {
    const request = pending.current;
    pending.current = null;
    request?.abort();
    setBusy(false);
  }, []);
  const lock = useCallback(() => {
    cancel();
    setToken("");
  }, [cancel]);
  useEffect(() => {
    if (window.location.origin !== LOCAL_CONVERSATION_ORIGIN) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    fetch(LOCAL_CONVERSATION_PATH, { cache: "no-store", credentials: "omit", redirect: "error", signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const result = await response.json();
        if (!controller.signal.aborted && result.mode === "LOCAL_ONLY_READ_ONLY" && result.gateway === "EXISTING_JARVIS") setAvailable(true);
      }).catch(() => {}).finally(() => window.clearTimeout(timer));
    const hide = () => {
      if (document.hidden) {
        lock();
        clearQuery("");
        setAnswer("Local conversation cleared while hidden. No action was executed.");
      }
    };
    const leave = () => lock();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      lock();
    };
  }, [lock, clearQuery, setAnswer]);
  async function ask(question: string) {
    if (!available || window.location.origin !== LOCAL_CONVERSATION_ORIGIN || pending.current) return;
    if (!/^[A-Za-z0-9_-]{32,180}$/.test(token) || !question.trim() || question.length > 1500) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    const deadline = window.setTimeout(() => controller.abort(), 116000);
    setAnswer("Local model is answering from its own sanitized snapshot. No action is being executed.");
    clearQuery("");
    try {
      const response = await fetch(LOCAL_CONVERSATION_PATH, {
        method: "POST", credentials: "omit", cache: "no-store", redirect: "error",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ question: question.trim() }), signal: controller.signal,
      });
      if (pending.current !== controller) return;
      if (!response.ok) {
        if (response.status === 401) setToken("");
        setAnswer(response.status === 429 ? "Local model busy. Try again after its current reply." :
          "Local AI unavailable or token rejected. No answer fabricated; no action executed.");
        return;
      }
      const result = await response.json();
      if (pending.current !== controller || controller.signal.aborted) return;
      if (result.mode !== "READ_ONLY_NO_ACTIONS" || result.answer_kind !== "LOCAL_MODEL_UNVERIFIED" ||
          typeof result.answer !== "string" || !result.answer.trim() || result.answer.length > 8000 ||
          typeof result.source_fresh !== "boolean" ||
          (result.source_timestamp !== null && (typeof result.source_timestamp !== "string" || !Number.isFinite(Date.parse(result.source_timestamp)))) ||
          (result.source_fresh && result.source_timestamp === null)) throw new Error("Invalid response");
      setAnswer("LOCAL AI · UNVERIFIED MODEL OUTPUT · " +
        (result.source_fresh ? "Gateway snapshot fresh" : "Gateway snapshot stale or unavailable") +
        " · Snapshot " + (result.source_timestamp ?? "unknown") +
        " · No action executed.\n" + result.answer);
    } catch {
      if (pending.current === controller) setAnswer("Local conversation interrupted or unavailable. No answer fabricated; no action executed.");
    } finally {
      window.clearTimeout(deadline);
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return { available, token, setToken, busy, ask, cancel, lock };
}

function LocalConversationControls({ local, question, surface, stopVoice, setAnswer }: {
  local: ReturnType<typeof useLocalConversation>;
  question: string;
  surface: "desktop" | "mobile";
  stopVoice: () => void;
  setAnswer: (value: string) => void;
}) {
  if (!local.available) return null;
  return <section className={styles.localConversation} data-testid={surface + "-local-conversation"}>
    <p>LOCAL AI · Read-only model; gateway evidence is separate from this portal mirror.</p>
    <input aria-label="Local gateway token" type="password" autoComplete="off" maxLength={180}
      value={local.token} disabled={local.busy} onChange={event => local.setToken(event.target.value)} placeholder="Local gateway token (tab only)"/>
    <div className={styles.voiceButtons}>
      <button type="button" disabled={local.busy || !question.trim() || !/^[A-Za-z0-9_-]{32,180}$/.test(local.token)}
        onClick={() => { stopVoice(); void local.ask(question); }}>Ask local AI</button>
      <button type="button" disabled={!local.busy && !local.token}
        onClick={() => { local.lock(); stopVoice(); setAnswer("Local conversation locked. No action executed."); }}>Lock local AI</button>
    </div>
    <p role="status">{local.busy ? "Waiting for local model" : "No cloud conversation fallback. Token is not saved."}</p>
  </section>;
}

export default function JarvisPortal() {
  const [snapshot,setSnapshot] = useState<JarvisState | null>(null);
  const [projects,setProjects] = useState<JarvisProject[]>([]);
  const [readModelStatus,setReadModelStatus] = useState<"loading"|"demo"|"operator"|"mirror"|"unavailable">("loading");
  const [readModelIssue,setReadModelIssue] = useState("The read-model API has not returned verified evidence.");
  const agents = snapshot?.agents ?? [];
  const tasks = snapshot?.tasks ?? [];
  const portalBuild = snapshot?.portal?.buildSha || "unknown";
  const portalEnvironment = snapshot?.portal?.environment || "unknown";
  const [selectedProjectId,setSelectedProjectId] = useState("jarvis");
  const [selectedAgentId,setSelectedAgentId] = useState<string | null>(null);
  const [selectedTaskId,setSelectedTaskId] = useState<string | null>(null);
  const [pendingAssignment,setPendingAssignment] = useState<{agentId:string;projectId:string}|null>(null);
  const [assignmentRole,setAssignmentRole] = useState("Assist");
  const [query,setQuery] = useState("");
  const voice = useFounderVoice(setQuery);
  const [jarvisAnswer,setJarvisAnswer] = useState("Ask what changed, what is blocked, which agents are working, or what needs your approval.");
  const local = useLocalConversation(setJarvisAnswer, setQuery);
  const [approvalState,setApprovalState] = useState<Record<string,string>>({});
  const [mobileView,setMobileView] = useState<"jarvis"|"agents"|"projects"|"tasks"|"approvals"|"history">("jarvis");

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prior = {
      htmlHeight: html.style.height,
      htmlOverflow: html.style.overflow,
      bodyHeight: body.style.height,
      bodyMinHeight: body.style.minHeight,
      bodyOverflow: body.style.overflow,
    };
    html.style.height = "100%";
    html.style.overflow = "hidden";
    body.style.height = "100%";
    body.style.minHeight = "0";
    body.style.overflow = "hidden";
    return () => {
      html.style.height = prior.htmlHeight;
      html.style.overflow = prior.htmlOverflow;
      body.style.height = prior.bodyHeight;
      body.style.minHeight = prior.bodyMinHeight;
      body.style.overflow = prior.bodyOverflow;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let active: AbortController | undefined;
    let nextPoll: number | undefined;
    let requestDeadline: number | undefined;

    function showUnavailable(hint: string) {
      local.lock();
      voice.stopVoice();
      setQuery("");
      setJarvisAnswer("Company read model unavailable. Ask again after a verified snapshot returns.");
      setSnapshot(null);
      setProjects([]);
      setReadModelIssue(hint);
      setReadModelStatus("unavailable");
    }

    // Serialize ordinary polls. A stalled request is retired at its deadline;
    // only the controller that owns this cycle may update state or reschedule.
    function finish(controller: AbortController) {
      if (active !== controller) return;
      window.clearTimeout(requestDeadline);
      requestDeadline = undefined;
      active = undefined;
      if (!cancelled) nextPoll = window.setTimeout(refresh, 5000);
    }

    async function refresh() {
      nextPoll = undefined;
      if (cancelled || active) return;
      const controller = new AbortController();
      active = controller;
      const current = () => !cancelled && active === controller && !controller.signal.aborted;

      requestDeadline = window.setTimeout(() => {
        if (!current()) return;
        controller.abort();
        showUnavailable("The read-model request timed out. Wait for the next verified snapshot.");
        finish(controller);
      }, 10000);

      try {
        const response = await fetch("/api/jarvis/state", { cache: "no-store", signal: controller.signal });
        if (!current()) return;
        if (!response.ok) {
          let reason: unknown;
          try {
            const problem = await response.json();
            reason = problem && typeof problem === "object" ? problem.reason : undefined;
          } catch {
            reason = undefined;
          }
          if (current()) showUnavailable(unavailableHint(reason, response.status));
          return;
        }
        const next = (await response.json()) as JarvisState;
        if (!current()) return;
        setSnapshot(next);
        setProjects(next.projects);
        setReadModelIssue("");
        setReadModelStatus(next.source);
      } catch {
        if (current()) showUnavailable("The browser could not reach the read-model API. Check the current Preview deployment, protection session and network.");
      } finally {
        finish(controller);
      }
    }

    refresh();
    return () => {
      cancelled = true;
      window.clearTimeout(nextPoll);
      window.clearTimeout(requestDeadline);
      const controller = active;
      active = undefined;
      controller?.abort();
    };
  }, []);

  const selectedProject = useMemo(() => projects.find(p=>p.id===selectedProjectId) || projects[0] || null, [projects,selectedProjectId]);
  const selectedAgent = useMemo(() => agents.find(a=>a.id===selectedAgentId) || null,[agents,selectedAgentId]);
  const selectedTask = useMemo(() => tasks.find(t=>t.id===selectedTaskId) || null,[tasks,selectedTaskId]);
  const projectTasks = useMemo(() => selectedProject ? tasks.filter(t=>t.projectId===selectedProject.id) : [],[tasks,selectedProject]);
  const assigned = new Set(selectedProject?.agentIds ?? []);
  const reviewQueueCount = tasks.filter(task=>task.state==="review").length;
  const ciInfrastructureBlockers = tasks.filter(task =>
    task.state==="blocked" && /\b(ci|runner|infrastructure)\b/i.test(`${task.title} ${task.detail}`)
  ).length;
  const sourceLive = snapshot?.readModel?.liveConnected === true || snapshot?.source==="mirror";
  const sourceLabel = snapshot?.readModel?.label || (snapshot?.source==="mirror" ? "TRUSTED LIVE MIRROR" : snapshot?.source==="operator" ? "STATIC FALLBACK · NOT LIVE" : "PREVIEW FIXTURE");
  const sourceReason = snapshot?.readModel?.reason || (sourceLive ? "Signed Trusted mirror connected." : "No live signed mirror is connected.");
  const readFreshness = snapshot?.mirror ? `${snapshot.mirror.ageSeconds}s old` : snapshot?.source==="operator" ? `static as of ${snapshot.generatedAt.slice(11,16)} UTC` : "preview fixture";
  const parallelLanes = useMemo(() => projects.map(project => {
    const laneTasks = tasks.filter(task => task.projectId === project.id);
    // Only fresh signed-mirror LIVE task evidence counts as currently executing.
    // Planned NEXT/QUEUED work must never inflate the visible worker activity.
    const active = sourceLive ? laneTasks.filter(task => task.state === "live").length : 0;
    const queued = laneTasks.filter(task => task.state === "next" || task.state === "queued").length;
    const review = laneTasks.filter(task => task.state === "review").length;
    const founder = laneTasks.filter(task => task.state === "founder").length;
    const blocked = laneTasks.filter(task => task.state === "blocked").length;
    const done = laneTasks.filter(task => task.state === "done").length;
    const laneState: TaskState = founder ? "founder" : blocked ? "blocked" : review ? "review" : active ? "live" : done ? "done" : "queued";
    return { project, active, queued, review, founder, blocked, done, total: laneTasks.length, laneState };
  }).filter(lane => lane.total > 0 || lane.project.agentIds.length > 0), [projects,tasks,sourceLive]);
  const trackedParallelLanes = parallelLanes.length;
  // Demo/operator fallback tasks represent planning context, not live execution.
  const workingNow = sourceLive ? tasks.filter(task=>task.state==="live") : [];
  const workingTitles = workingNow.slice(0,3);
  const blockedNow = tasks.filter(task=>task.state==="blocked").slice(0,3);
  const nextUnlock = tasks.find(task=>task.state==="next") || blockedNow[0] || tasks.find(task=>task.state==="review") || null;
  const recentProof = tasks.filter(task=>task.state==="done").slice(0,3);
  const autonomyHeld = /off|blocked|waiting|review/i.test(snapshot?.finishChain.runtime ?? "");

  function startDrag(event:DragEvent<HTMLButtonElement>,agentId:string){
    event.dataTransfer.setData("text/agent-id",agentId);
    event.dataTransfer.effectAllowed="copy";
  }
  function dropAgent(event:DragEvent<HTMLButtonElement>,projectId:string){
    event.preventDefault();
    const agentId=event.dataTransfer.getData("text/agent-id");
    if(agentId) setPendingAssignment({agentId,projectId});
  }
  function confirmAssignment(){
    if(!pendingAssignment) return;
    local.cancel();
    if(snapshot?.source==="mirror"){
      setJarvisAnswer("The live Founder Intent path is not activated yet. No assignment was written; the trusted mirror remains read-only.");
      setPendingAssignment(null);
      return;
    }
    setProjects(current=>current.map(project=>{
      if(project.id!==pendingAssignment.projectId || project.agentIds.includes(pendingAssignment.agentId)) return project;
      return {...project,agentIds:[...project.agentIds,pendingAssignment.agentId],assignments:[...project.assignments,{agentId:pendingAssignment.agentId,role:assignmentRole as JarvisProject["assignments"][number]["role"]}]};
    }));
    setSelectedProjectId(pendingAssignment.projectId);
    setPendingAssignment(null);
  }
  function askJarvis(question = query){
    if (!snapshot || !question.trim()) return;
    local.cancel();
    voice.stopVoice();
    const normalized=question.toLowerCase();
    let answer="I can summarize company state, agent assignments, project worklanes, approvals and blockers from the governed read model.";
    if(normalized.includes("block")){
      const blocked=tasks.filter(task=>task.state==="blocked");
      answer=blocked.length
        ? `The current read model exposes ${blocked.length} blocked item${blocked.length===1?"":"s"}: ${blocked.slice(0,3).map(task=>task.title).join("; ")}.`
        : "The current read model exposes no blocked task. That does not imply unexposed systems are healthy.";
    }
    if(normalized.includes("agent")){
      const running=agents.filter(agent=>agent.state==="running").length;
      const unknown=agents.filter(agent=>agent.state==="unknown").length;
      answer=snapshot?.source==="mirror"
        ? `The sanitized mirror explicitly marks ${running} agent${running===1?"":"s"} running and leaves ${unknown} agent${unknown===1?"":"s"} with unknown live activity. I will not infer activity from org membership.`
        : "This is a preview or static fallback, not live worker execution evidence. Select an agent to inspect its recorded assignments and skills.";
    }
    if(normalized.includes("approval")){
      const needsFounder=tasks.filter(task=>task.state==="founder");
      answer=`The current read model exposes ${needsFounder.length} item${needsFounder.length===1?"":"s"} needing Founder action. The remote signed-intent path is still off, so this portal does not record a decision yet.`;
    }
    if(normalized.includes("revenue") && snapshot){
      answer=`The read model shows ${snapshot.revenue.qualifiedProspects} qualified prospects, ${snapshot.revenue.pendingIndependentReview} pending independent review, and ${snapshot.revenue.historicalReviewedCoverage} with historical independent-review coverage. ${snapshot.revenue.currentEvidenceValidFounderApproved===null?"The current evidence-valid Founder-approved subset is not supplied by this mirror.":`${snapshot.revenue.currentEvidenceValidFounderApproved} Founder-approved unsent identities are explicitly revalidated as evidence-valid, with ${snapshot.revenue.knownRequalificationHolds ?? "unknown"} known evidence-drift holds.`} Outbound is ${snapshot.revenue.outboundHeld?"held":"not marked held"} by the current authority state.`;
    }
    setJarvisAnswer(`${sourceLabel}. Snapshot ${snapshot.generatedAt}. ${answer} Read-only; no action executed.`);
    setQuery("");
  }

  const approvalItems = tasks
    .filter(task=>task.state==="founder")
    .slice(0,5)
    .map(task=>({
      id:task.id,
      title:task.title,
      meta:`${task.project} · ${task.agent}`,
      risk:"GATED",
    }));

  function recordApprovalPreview(id:string, decision:"APPROVED PREVIEW"|"REJECTED PREVIEW"){
    local.cancel();
    if(snapshot?.source==="mirror"){
      setJarvisAnswer("Founder Intent signing is not activated. The trusted mirror is read-only, so no approval or rejection was recorded.");
      return;
    }
    setApprovalState(state=>({...state,[id]:decision}));
  }

  if(!snapshot || !selectedProject){
    return (
      <main className={styles.portal}>
        <div className={styles.grid}/>
        <header className={styles.topbar}>
          <div className={styles.brand}><span className={styles.mark}>M</span><div><strong>MARKETECH DIGITAL</strong><small>JARVIS · COMPANY OS</small></div></div>
          <div className={styles.askTop}><span>⌕</span><input disabled placeholder="JARVIS read model unavailable"/><button disabled>ASK</button></div>
          <div className={styles.founder}><i/><div><strong>Founder</strong><small>{readModelStatus.toUpperCase()} · NO AUTHORITY</small></div></div>
        </header>
        <section className={styles.stateGate} data-testid="read-model-gate">
          <small>{readModelStatus==="loading"?"CONNECTING TO READ MODEL":"READ MODEL UNAVAILABLE"}</small>
          <h1>{readModelStatus==="loading"?"Loading governed company state…":"JARVIS will not show demo data as live state."}</h1>
          <p>{readModelStatus==="loading"?"Waiting for a validated DEMO or Trusted Control Plane mirror response.":"The current mirror is missing, stale, malformed, or unreachable. Remote authority remains off and stale company data is hidden."}</p>
          {readModelStatus==="unavailable" && <p data-testid="read-model-diagnostic" role="status">{readModelIssue}</p>}
        </section>
        <footer className={styles.footer}><span data-testid="read-model-status">PRIVATE FOUNDER PORTAL · {readModelStatus.toUpperCase()} READ MODEL</span><span>FAIL CLOSED · NO STALE FALLBACK</span><span>REMOTE AUTHORITY OFF</span></footer>
      </main>
    );
  }

  return (
    <main className={styles.portal}>
      <div className={styles.grid}/>
      <header className={styles.topbar}>
        <div className={styles.brand}><span className={styles.mark}>M</span><div><strong>MARKETECH DIGITAL</strong><small>JARVIS · COMPANY OS</small></div></div>
        <div className={styles.askTop}><span>⌕</span><input data-testid="desktop-ask-input" aria-label="Ask JARVIS" maxLength={1500} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&askJarvis()} placeholder="Ask JARVIS about company status"/><button onClick={()=>askJarvis()}>ASK</button></div>
        <div className={styles.founder}><i/><div><strong>Founder</strong><small>{readModelStatus.toUpperCase()} READ MODEL · NO AUTHORITY</small></div></div>
        <section className={[styles.liveSourceBanner,sourceLive?styles.liveSourceConnected:styles.liveSourceOffline].join(" ")} data-testid="live-source-banner">
          <div>
            <small>{sourceLive?"LIVE COMPANY TELEMETRY":"DASHBOARD SOURCE"}</small>
            <strong>{sourceLive?"TRUSTED LIVE MIRROR CONNECTED":"STATIC FALLBACK · NOT LIVE"}</strong>
            <span>{sourceLive?"Agent missions, evidence and progress may update from the signed Trusted mirror.":"No live agent mission telemetry; progress stays unknown until the signed mirror is connected."}</span>
          </div>
          <aside>
            <b>{sourceLive?"AUTO-REFRESH LIVE":"LIVE SYNC OFF"}</b>
            <small>{sourceLive?readFreshness:"#104 signed mirror activation pending"}</small>
          </aside>
        </section>
      </header>

      <nav className={styles.mobileNav} data-testid="mobile-nav" aria-label="JARVIS mobile sections">
        {([
          ["jarvis","JARVIS"],
          ["agents","Agents"],
          ["projects","Projects"],
          ["tasks","Tasks"],
          ["approvals","Approvals"],
          ["history","History"],
        ] as const).map(([id,label])=><button key={id} className={mobileView===id?styles.mobileNavActive:""} onClick={()=>{local.cancel();voice.stopVoice();setMobileView(id)}}>{label}</button>)}
      </nav>

      <div className={styles.mobileShell} data-testid="mobile-shell">
        {mobileView==="jarvis"&&<section className={styles.mobileHome} data-testid="mobile-home">
          <div className={styles.mobileBrief}>
            <div><small>FOUNDER SNAPSHOT</small><span>{snapshot.source.toUpperCase()} · BUILD {portalBuild.slice(0,8)}{snapshot.mirror?` · ${snapshot.mirror.ageSeconds}s`:""}</span></div>
            <h1>Good afternoon, Basit.</h1>
            <p>{sourceLive?"Trusted live mirror connected. Unknown activity stays unknown.":"STATIC FALLBACK · NOT LIVE. The signed mirror is not connected, so agent activity/progress is not inferred."}</p>
            <div className={styles.mobilePulse}>
              <b>{tasks.filter(t=>t.state==="live").length}<small>live</small></b>
              <b>{tasks.filter(t=>t.state==="review").length}<small>review</small></b>
              <b>{tasks.filter(t=>t.state==="blocked").length}<small>blocked</small></b>
              <b>{tasks.filter(t=>t.state==="founder").length}<small>needs you</small></b>
            </div>
            <div className={styles.mobileCritical}>
              <div><small>BLOCKED NOW</small><strong>{blockedNow[0]?.title || "No exposed blocker"}</strong></div>
              <div><small>NEXT UNLOCK</small><strong>{nextUnlock?.title || "No next gate exposed"}</strong></div>
            </div>
          </div>

          <div className={styles.mobileAgentWheel}>
            <div className={styles.mobileCore}><b>J</b><span>JARVIS</span></div>
            {agents.slice(0,6).map(agent=><button data-testid={`mobile-agent-${agent.id}`} title={agent.name} key={agent.id} onClick={()=>setSelectedAgentId(agent.id)} className={styles[agent.state]}>
              <b>{agent.short}</b><span>{agent.name}</span><small>{stateLabel[agent.state]}</small>
            </button>)}
          </div>

          <section className={styles.mobileNeeds}>
            <header><span>APPROVAL PREVIEW</span><b>{approvalItems.filter(a=>!approvalState[a.id]).length}</b></header>
            {approvalItems.length===0&&<p data-testid="no-founder-approval">No Founder decision required. Current gates are review or infrastructure-held.</p>}
            {approvalItems.slice(0,2).map(item=><article key={item.id}>
              <div><strong>{item.title}</strong><small>{item.meta}</small></div><em>{approvalState[item.id]||item.risk}</em>
              {!approvalState[item.id]&&<span className={styles.mobileReviewAction}><button onClick={()=>setMobileView("approvals")}>Review</button></span>}
            </article>)}
            {approvalItems.length>2&&<button className={styles.mobileMore} onClick={()=>setMobileView("approvals")}>View all preview approvals</button>}
          </section>

          <section className={styles.mobileAsk}>
            <header>ASK JARVIS</header>
            <div data-testid="mobile-jarvis-answer">{jarvisAnswer}</div>
            <label><input data-testid="mobile-ask-input" aria-label="Ask JARVIS" maxLength={1500} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&askJarvis()} placeholder="What changed? What is blocked?"/><button onClick={()=>askJarvis()}>Ask</button></label>
            <FounderVoiceControls voice={voice} answer={jarvisAnswer} surface="mobile"/>
            <LocalConversationControls local={local} question={query} surface="mobile" stopVoice={voice.stopVoice} setAnswer={setJarvisAnswer}/>
          </section>
        </section>}

        {mobileView==="agents"&&<section className={styles.mobilePanel} data-testid="mobile-agents">
          <header><div><small>WORKFORCE</small><h2>Agents</h2></div><b>{agents.length}</b></header>
          <div className={styles.mobileAgentList}>{agents.map(agent=><button data-testid={`mobile-list-agent-${agent.id}`} key={agent.id} onClick={()=>setSelectedAgentId(agent.id)}>
            <b className={styles[agent.state]}>{agent.short}</b><div><strong>{agent.name}</strong><small>{agent.department} · {stateLabel[agent.state]}</small></div><em>{agent.workers.length} workers</em>
          </button>)}</div>
        </section>}

        {mobileView==="projects"&&<section className={styles.mobilePanel} data-testid="mobile-projects">
          <header><div><small>WORKLANES</small><h2>Projects</h2></div><b>{projects.length}</b></header>
          <div className={styles.mobileProjectList}>{projects.map(project=><button data-testid={`mobile-project-${project.id}`} key={project.id} onClick={()=>setSelectedProjectId(project.id)}>
            <div><strong>{project.name}</strong><small>{project.area}</small></div><em className={styles[project.state]}>{project.progressKnown===false?"UNKNOWN":`${project.progress}%`}</em>
            <span>{project.now}</span>
          </button>)}</div>
          <article className={styles.mobileProjectFocus}>
            <small>SELECTED</small><h3>{selectedProject.name}</h3><p>{selectedProject.now}</p><p><b>Next:</b> {selectedProject.next}</p>
          </article>
        </section>}

        {mobileView==="tasks"&&<section className={styles.mobilePanel} data-testid="mobile-tasks">
          <header><div><small>MISSION HORIZON</small><h2>Tasks</h2></div><b>{tasks.length}</b></header>
          <div className={styles.mobileTaskGroups}>{(["live","next","queued","review","founder","blocked","done"] as TaskState[]).map(state=>{
            const bucket=tasks.filter(task=>task.state===state);
            return <section key={state}><header><span>{taskLabel[state]}</span><b>{bucket.length}</b></header>{bucket.slice(0,5).map(task=><button key={task.id} onClick={()=>setSelectedTaskId(task.id)}><strong>{task.title}</strong><small>{task.project} · {task.agent}</small></button>)}</section>
          })}</div>
        </section>}

        {mobileView==="approvals"&&<section className={styles.mobilePanel} data-testid="mobile-approvals">
          <header><div><small>FOUNDER CONTROL</small><h2>Approvals</h2></div><b>{approvalItems.filter(a=>!approvalState[a.id]).length}</b></header>
          <div className={styles.mobileApprovalList}>
            {approvalItems.length===0&&<p data-testid="no-founder-approval">No Founder decision required. Current gates are review or infrastructure-held.</p>}
            {approvalItems.map(item=><article key={item.id}>
              <div><strong>{item.title}</strong><small>{item.meta}</small></div><em>{approvalState[item.id]||item.risk}</em>
              {!approvalState[item.id]&&<span><button onClick={()=>recordApprovalPreview(item.id,"APPROVED PREVIEW")}>Preview approve</button><button onClick={()=>recordApprovalPreview(item.id,"REJECTED PREVIEW")}>Preview reject</button></span>}
            </article>)}
          </div>
          <p className={styles.mobileSafety}>{snapshot.source==="mirror"?"Read-only mirror. Signed Founder Intents are not active.":"Preview decisions only; no consequential authority."}</p>
        </section>}

        {mobileView==="history"&&<section className={styles.mobilePanel} data-testid="mobile-history">
          <header><div><small>PROVENANCE</small><h2>History</h2></div><b>{selectedProject.history.length}</b></header>
          <article className={styles.mobileProjectFocus}><small>SELECTED PROJECT</small><h3>{selectedProject.name}</h3><p>{selectedProject.lastUpdate}</p></article>
          <div className={styles.mobileHistoryList}>{selectedProject.history.map(entry=><div key={entry}><b>{entry}</b><small>project evidence retained</small></div>)}</div>
          <article className={styles.mobileProvenance}>
            <small>READ MODEL</small><strong>{snapshot.source.toUpperCase()}</strong>
            <span>{snapshot.mirror?.contract || (snapshot.source==="operator" ? "operator-snapshot-v1" : "demo-preview-v1")}</span>
            <span>{snapshot.mirror?.workforceSourceSha ? `workforce ${snapshot.mirror.workforceSourceSha.slice(0,12)}…` : snapshot.source==="operator" ? "Operator snapshot; live worker provenance remains mirror-gated" : "No live workforce provenance in demo mode"}</span>
          </article>
        </section>}
      </div>

      <div className={styles.layout}>
        <aside className={styles.projects}>
          <div className={styles.railTitle}><span>PROJECT UNIVERSE</span><b>{projects.length}</b></div>
          <p>Choose a project to see what is happening now, what comes next, and which agents own the work.</p>
          <div className={styles.projectList}>
            {projects.map(project=>{
              const active=project.id===selectedProject.id;
              return <button data-testid={`project-${project.id}`} key={project.id} className={active?styles.projectActive:""} onClick={()=>setSelectedProjectId(project.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>dropAgent(e,project.id)}>
                <div><strong>{project.name}</strong><small>{project.area}</small></div>
                <span className={styles[project.state]}>{project.progressKnown===false?"—":`${project.progress}%`}</span>
                <em>{project.agentIds.length} agents</em>
                <div className={styles.projectProgress}><i style={{width:project.progressKnown===false?"0%":`${project.progress}%`}}/></div>
                <div className={styles.projectAgents}>
                  {project.agentIds.slice(0,5).map(id=><b key={id}>{agents.find(a=>a.id===id)?.short || "?"}</b>)}
                  {project.agentIds.length>5&&<b>+{project.agentIds.length-5}</b>}
                </div>
              </button>
            })}
          </div>
          <section className={styles.projectFocus} data-testid="selected-project-summary">
            <small>SELECTED PROJECT</small><h2>{selectedProject.name}</h2>
            <p>{selectedProject.now}</p>
            <div><span>{selectedProject.agentIds.length} assigned</span><span>{selectedProject.blocked} blocked</span><span>{projectTasks.length} tasks</span></div>
          </section>
        </aside>

        <section className={styles.center}>
          <div className={styles.sceneHeader}>
            <div><small>FOUNDER COMMAND DECK · {readModelStatus.toUpperCase()}</small><h1>{autonomyHeld?"Autonomy is held at one gate":"JARVIS operating state"}</h1><p>{readModelStatus==="mirror"?"Trusted company mirror. Unknown activity stays unknown.":readModelStatus==="operator"?"Plain-language operating truth: what is working, what is blocked, and what unlocks next.":"Preview data only; no consequential authority."}</p></div>
            <div className={styles.companyStats}><b>{workingNow.length}<small>mirror live</small></b><b>{blockedNow.length}<small>blocked</small></b><b>{recentProof.length}<small>recent proof</small></b></div>
            <div className={styles.truthStrip} data-testid="founder-truth-strip">
              <article><small>AUTONOMY</small><strong>{autonomyHeld?"BLOCKED":"READY"}</strong><span>{autonomyHeld?"Semantic review capacity · GATED":"Runtime gate clear"}</span></article>
              <article><small>MIRROR-REPORTED LIVE TASKS · REVIEW QUEUE {reviewQueueCount}</small><strong>{workingNow.length || "—"}</strong><span>{workingTitles.map(task=>task.title).join(" · ") || "No signed-mirror live task proof exposed"}</span></article>
              <article><small>BLOCKED · CI BLOCKERS {ciInfrastructureBlockers}</small><strong>{blockedNow.length}</strong><span>{blockedNow.map(task=>task.title).join(" · ") || "No exposed blocker"}</span></article>
              <article><small>NEXT UNLOCK</small><strong>{nextUnlock?.title.includes("#40")?"#40 PASS":"GATED"}</strong><span>{nextUnlock?.title || "No next gate exposed"} · GATED</span></article>
            </div>
          </div>

          <section className={styles.parallelLanes} data-testid="parallel-lanes">
            <header>
              <div><small>PARALLEL LANES · WORKSTREAMS</small><strong>{trackedParallelLanes} tracked / gated streams</strong></div>
              <span>Click a workstream to focus. Details stay below.</span>
            </header>
            <div className={styles.parallelLaneTrack}>
              {parallelLanes.map(lane=><button
                data-testid={`parallel-lane-${lane.project.id}`}
                key={lane.project.id}
                className={lane.project.id===selectedProject.id?styles.parallelLaneSelected:""}
                onClick={()=>setSelectedProjectId(lane.project.id)}
              >
                <div><strong>{lane.project.name}</strong><small className={styles[lane.project.state]}>{lane.project.state.replace("_"," ")}</small></div>
                <p>{lane.project.now}</p>
                <span>
                  <b>{lane.active}<small>MIRROR LIVE</small></b>
                  <b>{lane.queued}<small>QUEUED</small></b><b>{lane.review}<small>REVIEW</small></b>
                  <b>{lane.blocked}<small>BLOCKED</small></b>
                  <b>{lane.done}<small>DONE</small></b>
                </span>
              </button>)}
            </div>
          </section>

          <div className={styles.scene} data-testid="agent-scene">
            <div className={styles.sceneMode}><strong>Agent Constellation</strong><span>{sourceLive?"Live evidence drives progress · click any employee":"Static fallback · agent progress is intentionally blank until live evidence arrives"}</span></div>
            <div className={styles.orbitA}/><div className={styles.orbitB}/><div className={styles.orbitC}/>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{agents.map(agent=><line key={agent.id} data-state={agent.state} data-assigned={assigned.has(agent.id) ? "true" : "false"} className={sourceLive && agent.state==="running" && assigned.has(agent.id) ? styles.beamActive : styles.beam} x1="50" y1="50" x2={agent.x} y2={agent.y}/>)}</svg>
            <button className={styles.core} onClick={()=>setSelectedAgentId(null)}><span>J</span><strong>JARVIS</strong><small>COMPANY BRAIN</small><em>{selectedProject.name}</em></button>
            {agents.map(agent=>{
              const related=assigned.has(agent.id);
              return <button data-testid={`agent-${agent.id}`} data-assigned={related ? "true" : "false"} data-progress-known={agent.progress?.known===true ? "true" : "false"} draggable onDragStart={e=>startDrag(e,agent.id)} onClick={()=>setSelectedAgentId(agent.id)} key={agent.id} className={[styles.agent,styles[agent.state],related?styles.related:styles.unrelated].join(" ")} style={{left:`${agent.x}%`,top:`${agent.y}%`}}>
                <span>{agent.short}</span><div><strong>{agent.name}</strong><small>{agent.department} · {stateLabel[agent.state]}</small></div><i>{agent.progress?.known===true && Number.isFinite(agent.progress?.percent) ? Math.round(Number(agent.progress.percent)) + "%" : "—"}</i>
                <span className={[styles.agentProgressMini,agent.progress?.known===true?styles.agentProgressMiniKnown:styles.agentProgressMiniUnknown].join(" ")} aria-label={agent.progress?.known===true?"Evidence-backed agent progress":"Agent progress unknown"}>
                  <u style={{width:agent.progress?.known===true && Number.isFinite(agent.progress?.percent)?Math.max(0,Math.min(100,Number(agent.progress.percent)))+"%":"0%"}}/>
                </span>
                <span className={styles.workerSatellites} aria-label={`${agent.workers.length} workers`}>
                  {agent.workers.slice(0,3).map((worker,index)=><u key={worker.name} style={{transform:`rotate(${index*120}deg) translateX(27px)`}} title={worker.name}/>)}
                </span>
              </button>
            })}
            <div className={styles.sceneLegend}><span><i className={styles.runningDot}/>working</span><span><i className={styles.reviewDot}/>review</span><span><i className={styles.trainingDot}/>learning</span><span>moving beam = active assigned work</span></div>
          </div>

          <section className={styles.projectWorklane} data-testid="project-worklane">
            <div className={styles.worklaneHead}>
              <div><small>PROJECT WORKLANE</small><strong>{selectedProject.name}</strong><span>{selectedProject.lastUpdate}</span></div>
              <div className={styles.worklaneHealth}><b>{selectedProject.progressKnown===false?"—":`${selectedProject.progress}%`}</b><span className={styles[selectedProject.state]}>{selectedProject.state.replace("_"," ")}</span></div>
            </div>
            <div className={styles.worklaneGrid}>
              <article><small>OBJECTIVE</small><p>{selectedProject.objective}</p></article>
              <article><small>NOW</small><p>{selectedProject.now}</p></article>
              <article><small>NEXT</small><p>{selectedProject.next}</p></article>
            </div>
            <div className={styles.squadRow}>
              <small>SQUAD</small>
              <div>{selectedProject.assignments.map(assignment=>{
                const agent=agents.find(a=>a.id===assignment.agentId);
                return <button key={assignment.agentId} onClick={()=>setSelectedAgentId(assignment.agentId)}><b>{agent?.short || "?"}</b><span>{agent?.name || assignment.agentId}</span><em>{assignment.role}</em></button>
              })}</div>
            </div>
            <div className={styles.projectTaskStrip}>
              {(["live","next","queued","review","founder","blocked","done"] as TaskState[]).map(state=>{
                const bucket=projectTasks.filter(t=>t.state===state);
                return <button key={state} disabled={!bucket.length} onClick={()=>bucket[0]&&setSelectedTaskId(bucket[0].id)}><span>{taskLabel[state]}</span><b>{bucket.length}</b>{bucket[0]&&<small>{bucket[0].title}</small>}</button>
              })}
            </div>
          </section>

          <div className={styles.taskHorizon} data-testid="task-horizon">
            {(["live","next","queued","review","founder","blocked","done"] as TaskState[]).map(state=><div key={state}><header>{taskLabel[state]} <b>{tasks.filter(t=>t.state===state).length}</b></header>{tasks.filter(t=>t.state===state).slice(0,2).map(task=><button key={task.id} onClick={()=>setSelectedTaskId(task.id)}><strong>{task.title}</strong><small>{task.project} · {task.agent}</small></button>)}</div>)}
          </div>
        </section>

        <aside className={styles.founderRail}>
          <section className={styles.brief}>
            <div><small>FOUNDER BRIEF</small><span data-testid="jarvis-source-label">{sourceLabel} · BUILD {portalBuild.slice(0,8)}{snapshot.mirror?` · ${snapshot.mirror.ageSeconds}s old`:""}</span></div>
            <h2>Good afternoon, Basit.</h2>
            <p>{sourceLive?"Trusted live read model. Unknown work stays unknown.":sourceReason + " Static coordination context is never presented as live agent activity."}</p>
            <div className={styles.briefStats}><b>4<small>finish gates</small></b><b>{snapshot.revenue.qualifiedProspects}<small>prospects</small></b><b>{snapshot.revenue.outboundHeld ? 0 : snapshot.revenue.outreachSent}<small>outbound active</small></b></div>
          </section>

          <section className={styles.approvals}>
            <header data-testid="approvals-title"><span>APPROVAL PREVIEW <i>NO ACTION REQUIRED</i></span><b>{approvalItems.filter(a=>!approvalState[a.id]).length}</b></header>
            {approvalItems.length===0&&<p data-testid="no-founder-approval">No Founder decision required. Current gates are review or infrastructure-held.</p>}
            {approvalItems.map(item=><div key={item.id} className={approvalState[item.id]?styles.decided:""}>
              <div><strong>{item.title}</strong><small>{item.meta}</small></div><em>{approvalState[item.id]||item.risk}</em>
              {!approvalState[item.id]&&<span><button onClick={()=>recordApprovalPreview(item.id,"APPROVED PREVIEW")}>Preview approve</button><button onClick={()=>recordApprovalPreview(item.id,"REJECTED PREVIEW")}>Preview reject</button></span>}
            </div>)}
            <p>{approvalItems.length===0?"Approval cards appear only when a real Founder decision enters the governed task state.":snapshot.source==="mirror"?"Read-only mirror. Buttons do not record a decision until signed Founder Intents are activated.":"Preview only. Real buttons will create signed, expiring Founder Intents—never direct shell commands."}</p>
          </section>

          <section className={styles.jarvisChat}>
            <header>ASK JARVIS</header>
            <div className={styles.answer} data-testid="desktop-jarvis-answer">{jarvisAnswer}</div>
            <FounderVoiceControls voice={voice} answer={jarvisAnswer} surface="desktop"/>
            <LocalConversationControls local={local} question={query} surface="desktop" stopVoice={voice.stopVoice} setAnswer={setJarvisAnswer}/>
            <div className={styles.chips}><button onClick={()=>askJarvis("What is blocked?")}>Blockers</button><button onClick={()=>setJarvisAnswer("Select a project, then drag a glowing agent node onto it. JARVIS validates scope before creating an Assist assignment.")}>How do I assign help?</button><button onClick={()=>setJarvisAnswer("Agent -> Projects -> Workers -> History is preserved separately so you can see accountability and exact execution evidence.")}>Show history model</button></div>
          </section>
        </aside>
      </div>

      {selectedAgent&&<div className={styles.backdrop} onClick={()=>setSelectedAgentId(null)}><section className={styles.drawer} data-testid="agent-inspector" onClick={e=>e.stopPropagation()}>
        <button className={styles.close} onClick={()=>setSelectedAgentId(null)}>×</button>
        <small>AGENT INSPECTOR</small><h2>{selectedAgent.name}</h2><p>{selectedAgent.department} · {stateLabel[selectedAgent.state]} · {sourceLive?"LIVE SOURCE":"STATIC FALLBACK"}</p>
        <div className={styles.drawerGrid}>
          <article><small>CURRENT WORK</small><strong>{selectedAgent.task}</strong></article>
          <article><small>PROJECTS</small><strong>{projects.filter(p=>p.agentIds.includes(selectedAgent.id)).map(p=>p.name).join(", ")||"Unassigned"}</strong></article>
        </div>
        <h3>Progress</h3>
        <div className={styles.agentProgress} data-testid="agent-progress">
          <div><span>{selectedAgent.progress?.label || "Progress evidence unavailable"}</span><b>{selectedAgent.progress?.known===true && Number.isFinite(selectedAgent.progress?.percent)?Math.round(Number(selectedAgent.progress.percent))+"%":"—"}</b></div>
          <i><u style={{width:selectedAgent.progress?.known===true && Number.isFinite(selectedAgent.progress?.percent)?Math.max(0,Math.min(100,Number(selectedAgent.progress.percent)))+"%":"0%"}}/></i>
          <small>{selectedAgent.progress?.known===true?(selectedAgent.progress?.exact?"Exact checkpoint evidence":"Workflow-stage evidence · "+(selectedAgent.progress?.source||"unknown")):"No live/checkpoint evidence; no percentage is invented."}</small>
        </div>
        <h3>Employee resume</h3>
        <div className={styles.profileGrid}>
          <article><small>AGENT ID</small><strong>{selectedAgent.resume?.agentId || selectedAgent.id}</strong></article>
          <article><small>JOB</small><strong>{selectedAgent.resume?.jobTitle || selectedAgent.name}</strong></article>
          <article><small>JOB CODE</small><strong>{selectedAgent.resume?.jobCode || "Not assigned"}</strong></article>
          <article><small>WORKFORCE CLASS</small><strong>{selectedAgent.resume?.workforceClass || "Not exposed"}</strong></article>
          <article><small>MATURITY</small><strong>{selectedAgent.resume?.maturity || "Not exposed"}</strong></article>
          <article><small>REPORTS TO</small><strong>{selectedAgent.resume?.reportsTo || "Not exposed"}</strong></article>
        </div>
        {selectedAgent.resume?.mission&&<div className={styles.profileNote}><b>Mission</b><span>{selectedAgent.resume.mission}</span></div>}
        <h3>Skills</h3><div className={styles.skillRow}>{selectedAgent.skills.map(skill=><span key={skill}>{skill}</span>)}</div>
        <h3>Learning & improvement</h3>
        <div className={styles.learningBox}>
          <div><span>Self-learning</span><b>{selectedAgent.learning?.selfLearningActive?"PROVEN":"NOT YET PROVEN"}</b></div>
          <div><span>Promoted-skill evidence</span><b>{selectedAgent.learning?.promotionEvidenceCount ?? 0}</b></div>
          <p>{selectedAgent.learning?.note || "No governed learning evidence is exposed by this read model."}</p>
          {!!selectedAgent.learning?.competencies?.length&&<div className={styles.skillRow}>{selectedAgent.learning.competencies.map(skill=><span key={skill}>{skill}</span>)}</div>}
        </div>
        <h3>Performance evidence</h3>
        <div className={styles.profileGrid}>
          <article><small>ACTIVE TASKS</small><strong>{selectedAgent.performance?.activeTaskCount ?? "—"}</strong></article>
          <article><small>COMPLETED HISTORY</small><strong>{selectedAgent.performance?.completedHistoryCount ?? "—"}</strong></article>
          <article><small>BLOCKED TASKS</small><strong>{selectedAgent.performance?.blockedTaskCount ?? "—"}</strong></article>
          <article><small>HISTORY EVENTS</small><strong>{selectedAgent.performance?.historyEventCount ?? selectedAgent.history.length}</strong></article>
        </div>
        <h3>Workers</h3>{selectedAgent.workers.map(w=><div className={styles.historyRow} key={w.name}><b>{w.name}</b><span>{w.state}</span><small>{w.last}</small></div>)}
        <h3>Recent agent history</h3>{selectedAgent.history.map(h=><div className={styles.historyRow} key={h}><b>{h}</b><span>evidence retained</span></div>)}
        <h3>Project roles</h3>{projects.filter(p=>p.assignments.some(a=>a.agentId===selectedAgent.id)).map(project=>{
          const role=project.assignments.find(a=>a.agentId===selectedAgent.id)?.role;
          return <div className={styles.historyRow} key={project.id}><b>{project.name}</b><span>{role}</span><small>{project.now}</small></div>
        })}
      </section></div>}

      {selectedTask&&<div className={styles.backdrop} onClick={()=>setSelectedTaskId(null)}><section className={styles.drawer} onClick={e=>e.stopPropagation()}>
        <button className={styles.close} onClick={()=>setSelectedTaskId(null)}>×</button><small>TASK / MISSION</small><h2>{selectedTask.title}</h2><p>{taskLabel[selectedTask.state]} · {selectedTask.project} · {selectedTask.agent}</p><div className={styles.taskDetail}>{selectedTask.detail}</div><h3>Evidence chain</h3><div className={styles.historyRow}><b>Project → Agent → Worker → exact run/evidence</b><span>canonical model</span></div>
      </section></div>}

      {pendingAssignment&&<div className={styles.backdrop}><section className={styles.confirm}>
        <small>ASSIGN AGENT</small><h2>{agents.find(a=>a.id===pendingAssignment.agentId)?.name}</h2><p>to {projects.find(p=>p.id===pendingAssignment.projectId)?.name}</p>
        <label>Role<select value={assignmentRole} onChange={e=>setAssignmentRole(e.target.value)}><option>Assist</option><option>Specialist</option><option>Observer</option><option>Primary</option></select></label>
        <div className={styles.scopeBox}><span>Scope validation</span><b>Preview: bounded project scope only</b><small>No new production, financial or credential authority.</small></div>
        <footer><button onClick={()=>setPendingAssignment(null)}>Cancel</button><button onClick={confirmAssignment}>Assign preview</button></footer>
      </section></div>}

      <footer className={styles.footer}><span data-testid="read-model-status">PRIVATE FOUNDER PORTAL · {sourceLabel} · {readFreshness.toUpperCase()}</span><span data-testid="portal-build">BUILD {portalBuild.slice(0,12)} · {portalEnvironment.toUpperCase()} · 5S POLL</span><span>REMOTE CONTROLS GATED · MFA STAGED</span></footer>
    </main>
  );
}
