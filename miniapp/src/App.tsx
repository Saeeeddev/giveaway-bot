import { FormEvent, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { serverlessCall } from './lib/api.js';
import { applyTheme } from './lib/theme.js';
import { dir as dirOf, resolveLang, t } from './lib/i18n.js';
import { browsePath } from './lib/route.js';
import { canJoin, initialSession, reduceSession } from './lib/session.js';
import { deviceId } from './lib/device.js';
import { DiceStage } from './DiceStage';

type Channel = { id?: number; title?: string; username?: string };
type Task = { taskKey: string; key: string; met: boolean; detail?: string; verify?: boolean; channelId?: number | null };
type Giveaway = {
  id?: number;
  status?: string;
  postText?: string;
  winnerCount?: number;
  participantsCount?: number;
  dailyTokenOn?: boolean;
  joinBtnText?: string;
  endCondition?: string;
  endAt?: number;
  targetCount?: number;
  channel?: Channel;
  requiredChannels?: Channel[];
};
type Payload = {
  giveaway?: Giveaway;
  tasks?: Task[];
  conditions?: Array<{ key: string; met: boolean }>;
  captcha?: { prompt?: string };
  alreadyJoined?: boolean;
  lang?: string;
};

function webApp() {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
}

function launchLoc() {
  const startParam = webApp()?.initDataUnsafe?.start_param;
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    startParam,
  };
}

function applySafeTop() {
  const tg = webApp();
  const content = tg?.contentSafeAreaInset?.top || 0;
  const safe = tg?.safeAreaInset?.top || 0;
  const top = Math.max(content + safe, 28);
  document.documentElement.style.setProperty('--tg-safe-top', `${top}px`);
}

function applyViewport() {
  const tg = webApp();
  const height = tg?.viewportStableHeight;
  if (typeof height === 'number' && height > 0) {
    document.documentElement.style.setProperty('--tg-viewport-stable-height', `${height}px`);
  }
}

function channelHref(channel?: Channel) {
  if (channel?.username) return `https://t.me/${channel.username.replace(/^@/, '')}`;
  return '';
}

function openChannel(channel?: Channel) {
  const href = channelHref(channel);
  if (!href) return;
  const tg = webApp();
  if (tg && typeof tg.openTelegramLink === 'function') tg.openTelegramLink(href);
  else window.open(href, '_blank', 'noopener');
}

export default function App() {
  const startLang = resolveLang(webApp()?.initDataUnsafe?.user?.language_code || 'en');
  const [state, dispatch] = useReducer(reduceSession, null, () => initialSession(launchLoc(), startLang));
  const [langOpen, setLangOpen] = useState(false);
  const [pulse, setPulse] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dustRef = useRef<HTMLDivElement | null>(null);
  const celebRef = useRef<HTMLCanvasElement | null>(null);
  const celebParticles = useRef<
    Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      alpha: number;
      decay: number;
      gravity: number;
    }>
  >([]);
  const launch = state.launch;

  const applyDoc = useCallback((lang: string) => {
    const resolved = resolveLang(lang);
    document.documentElement.lang = resolved;
    document.documentElement.dir = dirOf(resolved);
  }, []);

  useEffect(() => {
    const tg = webApp();
    tg?.ready();
    tg?.expand();
    if (tg && typeof tg.requestFullscreen === 'function') {
      try {
        tg.requestFullscreen();
      } catch {
        tg.expand();
      }
    }
    applyTheme(document.documentElement, tg?.themeParams, tg?.colorScheme);
    applySafeTop();
    applyViewport();
    const onTheme = () => applyTheme(document.documentElement, tg?.themeParams, tg?.colorScheme);
    const onSafe = () => applySafeTop();
    const onViewport = () => applyViewport();
    tg?.onEvent('themeChanged', onTheme);
    tg?.onEvent('safeAreaChanged', onSafe);
    tg?.onEvent('contentSafeAreaChanged', onSafe);
    tg?.onEvent('viewportChanged', onViewport);
    tg?.onEvent('fullscreenChanged', onSafe);
    applyDoc(state.lang);
    return () => {
      tg?.offEvent('themeChanged', onTheme);
      tg?.offEvent('safeAreaChanged', onSafe);
      tg?.offEvent('contentSafeAreaChanged', onSafe);
      tg?.offEvent('viewportChanged', onViewport);
      tg?.offEvent('fullscreenChanged', onSafe);
    };
  }, [applyDoc, state.lang]);

  useEffect(() => {
    const container = dustRef.current;
    if (!container || container.childElementCount) return;
    for (let i = 0; i < 28; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'dust-dot';
      const size = (Math.random() * 2.8 + 1.4).toFixed(1);
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${(Math.random() * 96 + 2).toFixed(1)}%`;
      dot.style.top = `${(Math.random() * 78 + 8).toFixed(1)}%`;
      dot.style.setProperty('--dur', `${(Math.random() * 5 + 4).toFixed(1)}s`);
      dot.style.setProperty('--delay', `${(Math.random() * -8).toFixed(1)}s`);
      dot.style.setProperty('--max-op', `${(Math.random() * 0.55 + 0.25).toFixed(2)}`);
      container.appendChild(dot);
    }
  }, []);

  useEffect(() => {
    const canvas = celebRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let frame = 0;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const tick = () => {
      const parent = canvas.parentElement;
      if (parent && celebParticles.current.length > 0) {
        const rect = parent.getBoundingClientRect();
        ctx.clearRect(0, 0, rect.width, rect.height);
        for (let i = celebParticles.current.length - 1; i >= 0; i -= 1) {
          const p = celebParticles.current[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += p.gravity;
          p.vx *= 0.98;
          p.alpha -= p.decay;
          if (p.alpha <= 0) {
            celebParticles.current.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    resize();
    tick();
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const spawnCelebrationBurst = (originXRatio = 0.5, originYRatio = 0.43, amount = 32) => {
    const canvas = celebRef.current;
    const parent = canvas?.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const ox = rect.width * originXRatio;
    const oy = rect.height * originYRatio;
    const colors = ['#fff4b8', '#ffd147', '#f59e0b', '#34d399', '#ffffff'];
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4.0 + 1.4;
      celebParticles.current.push({
        x: ox + (Math.random() - 0.5) * 68,
        y: oy + (Math.random() - 0.5) * 48,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.3,
        size: Math.random() * 3.2 + 1.4,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1,
        decay: Math.random() * 0.018 + 0.014,
        gravity: 0.055,
      });
    }
  };

  const loadGiveaway = useCallback(
    async (id: number) => {
      try {
        const payload = (await serverlessCall('getGiveaway', { giveawayId: id })) as Payload;
        dispatch({ type: 'payload', payload });
        if (payload?.lang) {
          const lang = resolveLang(String(payload.lang));
          dispatch({ type: 'lang', lang });
          applyDoc(lang);
        }
      } catch (err) {
        dispatch({ type: 'error', err });
      }
    },
    [applyDoc],
  );

  const loadList = useCallback(async (cursor?: number | null) => {
    try {
      const page = (await serverlessCall('listActiveGiveaways', cursor ? { cursor } : {})) as {
        items?: unknown[];
        nextCursor?: number | null;
      };
      dispatch({
        type: 'list',
        items: page.items || [],
        nextCursor: page.nextCursor ?? null,
        replace: !cursor,
      });
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  }, []);

  useEffect(() => {
    if (launch.page === 'join' && launch.giveawayId) {
      void loadGiveaway(launch.giveawayId);
    } else if (launch.page === 'browse') {
      void loadList(null);
      if (launch.giveawayId) void loadGiveaway(launch.giveawayId);
    }
  }, [launch.page, launch.giveawayId, loadGiveaway, loadList]);

  const activeId = state.detailId || launch.giveawayId;

  const onJoin = async () => {
    if (!activeId) return;
    try {
      const tg = webApp();
      await serverlessCall('joinGiveaway', {
        giveawayId: activeId,
        deviceId: deviceId(),
        platform: tg?.platform,
        tgw_version: tg?.version,
      });
      const status = (await serverlessCall('getMyStatus', { giveawayId: activeId })) as {
        tokens?: number;
        inviteLink?: string;
      };
      dispatch({ type: 'joined', tokens: status.tokens, inviteLink: status.inviteLink });
      setPulse((n) => n + 1);
      void loadGiveaway(activeId);
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const onVerify = async (taskKey: string, extra: Record<string, unknown> = {}) => {
    if (!activeId) return;
    try {
      const result = await serverlessCall('verifyTask', { giveawayId: activeId, taskKey, ...extra });
      dispatch({ type: 'task', result });
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const onClaim = async () => {
    if (!activeId) return;
    try {
      const out = (await serverlessCall('claimDailyToken', { giveawayId: activeId })) as { applied?: boolean };
      dispatch({ type: 'claimed', applied: out.applied === true });
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const onLang = async (lang: string) => {
    setLangOpen(false);
    try {
      const out = (await serverlessCall('setLanguage', { lang })) as { lang?: string };
      const next = resolveLang(out.lang || lang);
      dispatch({ type: 'lang', lang: next });
      applyDoc(next);
    } catch (err) {
      dispatch({ type: 'lang', lang });
      applyDoc(lang);
      dispatch({ type: 'error', err });
    }
  };

  const openCard = (id: number) => {
    if (listRef.current) dispatch({ type: 'scroll', scroll: listRef.current.scrollTop });
    window.history.replaceState(null, '', browsePath(id));
    dispatch({ type: 'open-detail', id });
    void loadGiveaway(id);
  };

  const backToList = () => {
    window.history.replaceState(null, '', '/browse');
    dispatch({ type: 'back' });
    requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = state.scroll;
    });
  };

  const payload = state.payload as Payload | null;
  const showDetail = !(launch.page === 'browse' && !state.detailId);

  return (
    <div className="viewport-wrapper">
      <main className={`app-shell${showDetail ? '' : ' browse-shell'}${state.toast ? ' has-toast' : ''}`}>
        <div className="aurora-layer" aria-hidden="true">
          <div className="aurora-streak aurora-1" />
          <div className="aurora-streak aurora-2" />
          <div className="aurora-streak aurora-3" />
        </div>
        <div className="golden-halo" aria-hidden="true" />
        <div ref={dustRef} className="dust-container" aria-hidden="true" />
        <canvas ref={celebRef} className="celebration-canvas" aria-hidden="true" />
        {state.toast && !langOpen ? <div className="toast">{t(state.lang, state.toast)}</div> : null}

        <header className="topbar">
          <div>
            <button
              type="button"
              className="lang-btn"
              aria-label={t(state.lang, 'ma.language')}
              aria-expanded={langOpen}
              onClick={() => setLangOpen((open) => !open)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
              </svg>
            </button>
            {langOpen ? (
              <div className="lang-menu" role="menu">
                {(['en', 'fa', 'ru'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    className={state.lang === code ? 'active' : ''}
                    onClick={() => onLang(code)}
                  >
                    {t(state.lang, code === 'en' ? 'ma.langEn' : code === 'fa' ? 'ma.langFa' : 'ma.langRu')}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {launch.page === 'browse' && state.detailId ? (
            <button type="button" className="text-back" onClick={backToList}>
              {t(state.lang, 'common.back')}
            </button>
          ) : (
            <span />
          )}
        </header>

        {showDetail ? (
          <Detail
            lang={state.lang}
            payload={payload}
            canJoin={canJoin(state)}
            joined={state.joined || Boolean(payload?.alreadyJoined)}
            tokens={state.tokens}
            inviteLink={state.inviteLink}
            dailyClaimed={state.dailyClaimed}
            botNotAdmin={state.status === 'bot-not-admin'}
            pulse={pulse}
            fallbackId={activeId}
            onBurst={(strong) => spawnCelebrationBurst(0.5, 0.43, strong ? 44 : 20)}
            onJoin={onJoin}
            onVerify={onVerify}
            onClaim={onClaim}
          />
        ) : (
          <Browse
            lang={state.lang}
            listRef={listRef}
            list={state.list as Array<{
              id: number;
              channelTitle: string;
              summary: string;
              scheduled?: boolean;
              participantsCount: number;
              winnerCount: number;
            }>}
            nextCursor={state.nextCursor}
            onOpen={openCard}
            onMore={() => loadList(state.nextCursor)}
          />
        )}
      </main>
    </div>
  );
}

function Browse({
  lang,
  listRef,
  list,
  nextCursor,
  onOpen,
  onMore,
}: {
  lang: string;
  listRef: React.RefObject<HTMLDivElement | null>;
  list: Array<{
    id: number;
    channelTitle: string;
    summary: string;
    scheduled?: boolean;
    participantsCount: number;
    winnerCount: number;
  }>;
  nextCursor: number | null;
  onOpen: (id: number) => void;
  onMore: () => void;
}) {
  return (
    <div ref={listRef} className="stack" style={{ marginTop: 16, overflow: 'auto' }}>
      <section className="hero">
        <div className="live-pill">
          <span className="live-dot" />
          <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#e7b944' }}>
            {t(lang, 'ma.live')}
          </span>
        </div>
        <h1>{t(lang, 'menu.activeGiveaways')}</h1>
      </section>
      {list.length === 0 ? <p className="hint">{t(lang, 'ma.empty')}</p> : null}
      {list.map((card) => (
        <article key={card.id} className="glass-card browse-card" onClick={() => onOpen(card.id)} role="button">
          <strong>{card.channelTitle}</strong>
          <p className="giveaway-id" dir="ltr">
            {t(lang, 'ma.giveawayId', { id: card.id })}
          </p>
          <p className="info">{card.summary}</p>
          {card.scheduled ? <p className="hint">{t(lang, 'ma.scheduled')}</p> : null}
          <p className="hint">
            {t(lang, 'ma.participants', { n: card.participantsCount })} · {t(lang, 'ma.winners', { n: card.winnerCount })}
          </p>
        </article>
      ))}
      {nextCursor ? (
        <button type="button" className="cta-button" onClick={onMore}>
          {t(lang, 'common.next')}
        </button>
      ) : null}
    </div>
  );
}

function useCountdown(endAt?: number) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, (endAt || 0) - now);
  return {
    days: Math.floor(left / 86400),
    hours: Math.floor((left % 86400) / 3600),
    mins: Math.floor((left % 3600) / 60),
    secs: left % 60,
  };
}

function Detail({
  lang,
  payload,
  canJoin: unlocked,
  joined,
  tokens,
  inviteLink,
  dailyClaimed,
  botNotAdmin,
  pulse,
  fallbackId,
  onBurst,
  onJoin,
  onVerify,
  onClaim,
}: {
  lang: string;
  payload: Payload | null;
  canJoin: boolean;
  joined: boolean;
  tokens: number;
  inviteLink: string;
  dailyClaimed: boolean;
  botNotAdmin: boolean;
  pulse: number;
  fallbackId?: number | null;
  onBurst?: (strong: boolean) => void;
  onJoin: () => void;
  onVerify: (taskKey: string, extra?: Record<string, unknown>) => void;
  onClaim: () => void;
}) {
  const gw = payload?.giveaway;
  const countdown = useCountdown(gw?.endCondition === 'by_time' ? gw.endAt : undefined);
  const channels = gw?.requiredChannels || [];
  const tasks = (payload?.tasks || []).filter((task) => task.key !== 'subscription');
  const oneDevice = payload?.conditions?.some((row) => row.key === 'one_device');
  const captchaOpen = Boolean(payload?.captcha?.prompt) && !(payload?.tasks || []).find((task) => task.taskKey === 'captcha')?.met;

  const onCaptcha = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = String(data.get('answer') ?? '').trim();
    if (!/^[+-]?\d+$/.test(raw)) return;
    onVerify('captcha', { answer: Number(raw) });
  };

  const pad = (n: number, suffix: string) => `${String(n).padStart(2, '0')}${suffix}`;

  return (
    <>
      <section className="hero">
        <div className="live-pill">
          <span className="live-dot" />
          <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#e7b944' }}>
            {t(lang, 'ma.live')}
          </span>
        </div>
        <h1>{gw?.channel?.title || t(lang, 'ma.joinTitle')}</h1>
        {gw?.id || fallbackId ? (
          <p className="giveaway-id" dir="ltr">
            {t(lang, 'ma.giveawayId', { id: gw?.id || fallbackId })}
          </p>
        ) : null}
        {gw?.postText ? <p className="info">{gw.postText}</p> : null}
      </section>

      <DiceStage pulse={pulse} onBurst={onBurst} />

      <div className="stack">
        <section className="glass-card">
          <p className="section-label">{t(lang, 'ma.endsIn')}</p>
          {gw?.endCondition === 'by_count' ? (
            <p style={{ margin: '10px 0 0', fontWeight: 700 }}>{t(lang, 'ma.endsAtTarget', { n: gw.targetCount ?? 0 })}</p>
          ) : (
            <div className="countdown">
              <div className="unit">
                <span className="value">{pad(countdown.days, 'd')}</span>
                <span className="label">{t(lang, 'ma.days')}</span>
              </div>
              <span className="sep">:</span>
              <div className="unit">
                <span className="value">{pad(countdown.hours, 'h')}</span>
                <span className="label">{t(lang, 'ma.hrs')}</span>
              </div>
              <span className="sep">:</span>
              <div className="unit">
                <span className="value">{pad(countdown.mins, 'm')}</span>
                <span className="label">{t(lang, 'ma.mins')}</span>
              </div>
              <span className="sep">:</span>
              <div className="unit">
                <span className="value">{pad(countdown.secs, 's')}</span>
                <span className="label">{t(lang, 'ma.secs')}</span>
              </div>
            </div>
          )}
          <div className="divider" />
          <p className="hint">
            {t(lang, 'ma.winners', { n: gw?.winnerCount ?? 0 })} · {t(lang, 'ma.participants', { n: gw?.participantsCount ?? 0 })}
          </p>
        </section>

        <section className="glass-card">
          <p className="section-label">{t(lang, 'ma.requiredChannels')}</p>
          {channels.map((channel) => {
            const task = (payload?.tasks || []).find(
              (row) => row.key === 'subscription' && String(row.channelId) === String(channel.id),
            );
            return (
              <div key={String(channel.id || channel.title)} className="channel-row">
                <strong>
                  {task?.met ? '✓ ' : ''}
                  {channel.title || channel.username || task?.detail}
                </strong>
                <span style={{ display: 'flex', gap: 6 }}>
                  {channelHref(channel) ? (
                    <button type="button" className="mini-btn" onClick={() => openChannel(channel)}>
                      {t(lang, 'ma.subscribe')}
                    </button>
                  ) : null}
                  {task && !task.met ? (
                    <button type="button" className="mini-btn" onClick={() => onVerify(task.taskKey)}>
                      {t(lang, 'ma.verify')}
                    </button>
                  ) : null}
                </span>
              </div>
            );
          })}
        </section>

        {tasks.length || captchaOpen || oneDevice ? (
          <section className="glass-card">
            {tasks.map((task) => (
              <div key={task.taskKey || task.key} className="task-row">
                <span>
                  {task.met ? '✓' : '•'} {task.detail || task.key}
                </span>
                {task.verify && !task.met && task.taskKey !== 'captcha' ? (
                  <button type="button" className="mini-btn" onClick={() => onVerify(task.taskKey)}>
                    {t(lang, 'ma.verify')}
                  </button>
                ) : null}
              </div>
            ))}
            {oneDevice ? (
              <div className="task-row">
                <span>✓ {t(lang, 'conditions.oneDevice')}</span>
              </div>
            ) : null}
            {captchaOpen ? (
              <form onSubmit={onCaptcha} className="captcha-form">
                <input name="answer" inputMode="numeric" aria-label={payload?.captcha?.prompt} placeholder={payload?.captcha?.prompt} />
                <button type="submit" className="mini-btn">
                  {t(lang, 'ma.verify')}
                </button>
              </form>
            ) : null}
          </section>
        ) : null}

        {botNotAdmin ? <p className="hint">{t(lang, 'ma.botNotAdmin')}</p> : null}
        {gw?.status === 'cancelled' ? <p className="hint">{t(lang, 'conditions.giveawayCancelled')}</p> : null}
        {gw?.status === 'finished' || gw?.status === 'verifying' ? <p className="hint">{t(lang, 'errors.finished')}</p> : null}

        <button
          type="button"
          className={`cta-button${joined ? ' confirmed' : ''}`}
          disabled={!unlocked || joined}
          onClick={onJoin}
        >
          {joined ? t(lang, 'ma.entryConfirmed') : gw?.joinBtnText || t(lang, 'conditions.join')}
        </button>

        {joined ? (
          <section className="glass-card">
            <p>{t(lang, 'tokens.balance', { n: tokens })}</p>
            {inviteLink ? <p className="hint">{inviteLink}</p> : null}
            {gw?.dailyTokenOn ? (
              <button type="button" className="mini-btn" disabled={dailyClaimed} onClick={onClaim}>
                {t(lang, 'ma.claim')}
              </button>
            ) : null}
          </section>
        ) : null}

        <p className="footer-note">{t(lang, 'ma.freeEntry')}</p>
      </div>
    </>
  );
}
