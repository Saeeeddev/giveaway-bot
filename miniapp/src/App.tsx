import { FormEvent, useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { serverlessCall } from './lib/api.js';
import { applyTheme } from './lib/theme.js';
import { dir as dirOf, resolveLang, t } from './lib/i18n.js';
import { browsePath } from './lib/route.js';
import { canJoin, initialSession, reduceSession } from './lib/session.js';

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

export default function App() {
  const startLang = resolveLang(webApp()?.initDataUnsafe?.user?.language_code || 'en');
  const [state, dispatch] = useReducer(reduceSession, null, () => initialSession(launchLoc(), startLang));
  const listRef = useRef<HTMLDivElement | null>(null);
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
    applyTheme(document.documentElement, tg?.themeParams, tg?.colorScheme);
    const onTheme = () => applyTheme(document.documentElement, tg?.themeParams, tg?.colorScheme);
    tg?.onEvent('themeChanged', onTheme);
    applyDoc(state.lang);
    return () => tg?.offEvent('themeChanged', onTheme);
  }, [applyDoc, state.lang]);

  const loadGiveaway = useCallback(
    async (id: number) => {
      try {
        const payload = await serverlessCall('getGiveaway', { giveawayId: id });
        dispatch({ type: 'payload', payload });
        if (payload && typeof payload === 'object' && 'lang' in payload) {
          const lang = resolveLang(String((payload as { lang?: string }).lang));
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

  const onJoin = async () => {
    if (!launch.giveawayId && !state.detailId) return;
    const id = state.detailId || launch.giveawayId;
    try {
      await serverlessCall('joinGiveaway', { giveawayId: id });
      const status = (await serverlessCall('getMyStatus', { giveawayId: id })) as {
        tokens?: number;
        inviteLink?: string;
      };
      dispatch({ type: 'joined', tokens: status.tokens, inviteLink: status.inviteLink });
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const onVerify = async (taskKey: string, extra: Record<string, unknown> = {}) => {
    const id = state.detailId || launch.giveawayId;
    try {
      const result = await serverlessCall('verifyTask', { giveawayId: id, taskKey, ...extra });
      dispatch({ type: 'task', result });
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const onClaim = async () => {
    const id = state.detailId || launch.giveawayId;
    try {
      const out = (await serverlessCall('claimDailyToken', { giveawayId: id })) as { applied?: boolean };
      dispatch({ type: 'claimed', applied: out.applied === true });
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const onLang = async (lang: string) => {
    try {
      const out = (await serverlessCall('setLanguage', { lang })) as { lang?: string };
      const next = resolveLang(out.lang || lang);
      dispatch({ type: 'lang', lang: next });
      applyDoc(next);
    } catch (err) {
      dispatch({ type: 'error', err });
    }
  };

  const openCard = (id: number) => {
    if (listRef.current) dispatch({ type: 'scroll', scroll: listRef.current.scrollTop });
    const next = browsePath(id);
    window.history.replaceState(null, '', next);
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

  const copy = useMemo(() => {
    const lang = state.lang;
    return {
      join: t(lang, 'conditions.join'),
      back: t(lang, 'common.back'),
      verify: t(lang, 'ma.verify'),
      scheduled: t(lang, 'ma.scheduled'),
      claim: t(lang, 'ma.claim'),
      empty: t(lang, 'ma.empty'),
      oneDevice: t(lang, 'conditions.oneDevice'),
      unauthorized: t(lang, 'errors.unauthorized'),
      title: t(lang, 'menu.activeGiveaways'),
    };
  }, [state.lang]);

  const payload = state.payload as {
    giveaway?: {
      status?: string;
      postText?: string;
      winnerCount?: number;
      participantsCount?: number;
      dailyTokenOn?: boolean;
      channel?: { title?: string };
    };
    tasks?: Array<{ taskKey: string; key: string; met: boolean; detail?: string; verify?: boolean }>;
    conditions?: Array<{ key: string; met: boolean }>;
    captcha?: { prompt?: string };
    alreadyJoined?: boolean;
  } | null;

  return (
    <div className="app">
      {state.toast ? <div className="toast">{t(state.lang, state.toast)}</div> : null}
      <div className="row">
        <button type="button" onClick={() => onLang('en')}>
          {t(state.lang, 'lang.en')}
        </button>
        <button type="button" onClick={() => onLang('fa')}>
          {t(state.lang, 'lang.fa')}
        </button>
        <button type="button" onClick={() => onLang('ru')}>
          {t(state.lang, 'lang.ru')}
        </button>
      </div>

      {launch.page === 'browse' && !state.detailId ? (
        <div ref={listRef}>
          <h1>{copy.title}</h1>
          {(state.list as Array<{ id: number; channelTitle: string; summary: string; scheduled?: boolean; participantsCount: number; winnerCount: number }>).length ===
          0 ? (
            <p className="hint">{copy.empty}</p>
          ) : (
            (state.list as Array<{
              id: number;
              channelTitle: string;
              summary: string;
              scheduled?: boolean;
              participantsCount: number;
              winnerCount: number;
            }>).map((card) => (
              <div key={card.id} className="card" onClick={() => openCard(card.id)} role="button">
                <div className="row">
                  <strong>{card.channelTitle}</strong>
                  {card.scheduled ? <span className="badge">{copy.scheduled}</span> : null}
                </div>
                <p>{card.summary}</p>
                <p className="hint">
                  {t(state.lang, 'ma.participants', { n: card.participantsCount })} ·{' '}
                  {t(state.lang, 'ma.winners', { n: card.winnerCount })}
                </p>
              </div>
            ))
          )}
          {state.nextCursor ? (
            <button type="button" onClick={() => loadList(state.nextCursor)}>
              {t(state.lang, 'common.next')}
            </button>
          ) : null}
        </div>
      ) : (
        <Detail
          copy={copy}
          lang={state.lang}
          payload={payload}
          captchaPrompt={payload?.captcha?.prompt}
          canJoin={canJoin(state)}
          joined={state.joined}
          tokens={state.tokens}
          inviteLink={state.inviteLink}
          dailyOn={Boolean(payload?.giveaway?.dailyTokenOn)}
          dailyClaimed={state.dailyClaimed}
          botNotAdmin={state.status === 'bot-not-admin'}
          showBack={launch.page === 'browse'}
          onBack={backToList}
          onJoin={onJoin}
          onVerify={onVerify}
          onClaim={onClaim}
        />
      )}
    </div>
  );
}

function Detail({
  copy,
  lang,
  payload,
  captchaPrompt,
  canJoin: unlocked,
  joined,
  tokens,
  inviteLink,
  dailyOn,
  dailyClaimed,
  botNotAdmin,
  showBack,
  onBack,
  onJoin,
  onVerify,
  onClaim,
}: {
  copy: { join: string; back: string; verify: string; oneDevice: string; claim: string };
  lang: string;
  payload: {
    giveaway?: { status?: string; postText?: string; winnerCount?: number; participantsCount?: number; channel?: { title?: string } };
    tasks?: Array<{ taskKey: string; key: string; met: boolean; detail?: string; verify?: boolean }>;
    conditions?: Array<{ key: string; met: boolean }>;
  } | null;
  captchaPrompt?: string;
  canJoin: boolean;
  joined: boolean;
  tokens: number;
  inviteLink: string;
  dailyOn: boolean;
  dailyClaimed: boolean;
  botNotAdmin: boolean;
  showBack: boolean;
  onBack: () => void;
  onJoin: () => void;
  onVerify: (taskKey: string, extra?: Record<string, unknown>) => void;
  onClaim: () => void;
}) {
  const gw = payload?.giveaway;
  const onCaptcha = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = String(data.get('answer') ?? '').trim();
    if (!/^[+-]?\d+$/.test(raw)) return;
    onVerify('captcha', { answer: Number(raw) });
  };
  const oneDevice = payload?.conditions?.some((row) => row.key === 'one_device');
  return (
    <section>
      {showBack ? (
        <button type="button" onClick={onBack}>
          {copy.back}
        </button>
      ) : null}
      <h1>{gw?.channel?.title || t(lang, 'conditions.title', { id: '', channel: '' })}</h1>
      <p>{gw?.postText}</p>
      <p className="hint">
        {t(lang, 'ma.winners', { n: gw?.winnerCount ?? 0 })} · {t(lang, 'ma.participants', { n: gw?.participantsCount ?? 0 })}
      </p>
      {botNotAdmin ? <p>{t(lang, 'ma.botNotAdmin')}</p> : null}
      {gw?.status === 'cancelled' ? <p>{t(lang, 'conditions.giveawayCancelled')}</p> : null}
      {gw?.status === 'finished' || gw?.status === 'verifying' ? <p>{t(lang, 'errors.finished')}</p> : null}
      {joined ? <p>{t(lang, 'conditions.alreadyJoined')}</p> : null}
      <ul className="checklist">
        {(payload?.tasks || []).map((task) => (
          <li key={task.taskKey || task.key}>
            <span>
              {task.met ? '✅' : '❌'} {task.detail || task.key}
            </span>
            {task.verify && !task.met && task.taskKey !== 'captcha' ? (
              <button type="button" onClick={() => onVerify(task.taskKey)}>
                {copy.verify}
              </button>
            ) : null}
          </li>
        ))}
        {oneDevice ? (
          <li>
            <span>✅ {copy.oneDevice}</span>
          </li>
        ) : null}
      </ul>
      {captchaPrompt && !(payload?.tasks || []).find((task) => task.taskKey === 'captcha')?.met ? (
        <form onSubmit={onCaptcha} className="panel">
          <label>
            {captchaPrompt}
            <input name="answer" inputMode="numeric" />
          </label>
          <button type="submit">{copy.verify}</button>
        </form>
      ) : null}
      <button type="button" disabled={!unlocked || joined} onClick={onJoin}>
        {copy.join}
      </button>
      {joined ? (
        <div className="panel">
          <p>{t(lang, 'tokens.balance', { n: tokens })}</p>
          {inviteLink ? <p>{inviteLink}</p> : null}
          {dailyOn ? (
            <button type="button" disabled={dailyClaimed} onClick={onClaim}>
              {copy.claim}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
