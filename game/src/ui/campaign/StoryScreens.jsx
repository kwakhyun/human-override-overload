import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowsInSimple, ArrowsOutSimple, Broadcast, CaretLeft,
  CaretRight, Pause, Play, SkipForward,
} from '@phosphor-icons/react';
import { STORY_ART, STORY_EPISODES, availableStoryEpisodes, storyReadingTime } from '../../game/content/storyEpisodes.js';
import { useDialogFocusTrap } from '../useDialogFocusTrap.js';
import './story.css';

const pad = value => String(value).padStart(2, '0');

// Each portrait has its own eye line. Keep faces above the dialogue on a wide
// display, and frame the important subject of panoramic scenes on phones.
const framing = {
  aegis: '50% 5%', rhea: '54% 0%', mika: '43% 0%', hana: '49% 0%', ilya: '45% 2%',
  vesper: '55% 2%', nox: '50% 2%', sera: '50% 2%', title: '50% 42%',
  boarding: '66% 38%', eclipse: '50% 35%', ark: '55% 40%', throne: '50% 32%',
  knock: '46% 43%', names: '17% 37%', song: '77% 42%',
};

function StoryArt({ art, title, preview = false }) {
  const [failedArt, setFailedArt] = useState(null);
  const image = STORY_ART[art];
  return (
    <figure className="story-stage" style={{ '--story-focus': framing[art] }}>
      {failedArt === art
        ? <figcaption>장면 이미지를 불러오지 못했습니다. 대사는 계속 읽을 수 있습니다.</figcaption>
        : <img key={art} src={image} alt={`${title} 장면 일러스트`} decoding="async" fetchPriority={preview ? 'auto' : 'high'}
            draggable={false} onError={() => setFailedArt(art)} />}
    </figure>
  );
}

export function StorySceneScreen({ episodeId, onComplete, replay = false }) {
  const episode = STORY_EPISODES[episodeId];
  const [index, setIndex] = useState(0);
  const [auto, setAuto] = useState(false);
  const [gallery, setGallery] = useState(false);
  const root = useRef(null), nextButton = useRef(null);
  const completed = useRef(false), lastAction = useRef(-Infinity);
  const current = episode.lines[index];
  const last = index === episode.lines.length - 1;
  const delay = storyReadingTime(current.text);
  useDialogFocusTrap(root);

  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    setAuto(false);
    onComplete();
  }, [onComplete]);

  const move = useCallback(step => {
    setAuto(false);
    const now = performance.now();
    if (completed.current || now - lastAction.current < 180) return;
    lastAction.current = now;
    if (step > 0 && last) finish();
    else {
      setIndex(Math.max(0, index + step));
      nextButton.current?.focus({ preventScroll: true });
    }
  }, [index, last, finish]);

  // A user must acknowledge the last line. AUTO never commits campaign
  // progress on its own, or turns pages when the game loses focus.
  useEffect(() => {
    if (!auto) return;
    const stop = () => setAuto(false);
    const timer = window.setTimeout(() => {
      if (document.hidden || completed.current) return stop();
      if (index + 2 === episode.lines.length) stop();
      setIndex(index + 1);
    }, delay);
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [index, delay, episode, auto]);

  const toggleArt = () => {
    setAuto(false);
    setGallery(value => !value);
  };
  const handleKey = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (!['ArrowLeft', 'ArrowRight', ' ', 'Enter', 'Escape'].includes(event.key)) return;
    if (event.repeat) { event.preventDefault(); return; }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (gallery) toggleArt();
      else if (auto) setAuto(false);
      else if (replay) finish();
      return;
    }
    if (gallery) return;
    if ([' ', 'Enter'].includes(event.key) && event.target.closest?.('button:not([data-story-next])')) return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  };
  const nextArt = episode.lines.slice(index + 1).find(line => line.art !== current.art)?.art;
  useEffect(() => {
    if (nextArt) { const img = new Image(); img.src = STORY_ART[nextArt]; }
  }, [nextArt]);

  return (
    <main className={`story-screen${gallery ? ' is-gallery' : ''}`} ref={root} tabIndex={-1}
      role="dialog" aria-modal="true" aria-label={episode.title} onKeyDown={handleKey}>
      <StoryArt art={current.art} title={episode.title} />
      <header className="story-header">
        <div hidden={gallery}><span>{episode.subtitle}</span><h1>{episode.title}</h1></div>
        <nav aria-label="장면 보기 설정">
          {!gallery && (
            <button type="button" onClick={finish} className="story-exit">
              {replay ? <ArrowLeft weight="bold" /> : <SkipForward weight="fill" />}
              {replay ? '기록으로 돌아가기' : '장면 건너뛰기'}
            </button>
          )}
          <button type="button" className="story-art-toggle" onClick={toggleArt}
            aria-label={gallery ? '대사로 돌아가기' : '원화 전체 보기'} title={gallery ? '대사로 돌아가기' : '원화 전체 보기'}>
            {gallery ? <ArrowsInSimple weight="bold" /> : <ArrowsOutSimple weight="bold" />}
          </button>
        </nav>
      </header>
      {!gallery && <>
        <button type="button" className="story-advance-area" tabIndex={-1} aria-hidden="true"
          onMouseDown={event => event.preventDefault()} onClick={() => move(1)} />
        <section className="story-dialogue">
          <div className="story-speaker">
            <strong>{current.speaker}</strong>
            <span className="story-position">{pad(index + 1)} <i>/</i> {pad(episode.lines.length)}</span>
          </div>
          <div aria-live="polite" aria-atomic="true" className="story-lines">
            <span className="visually-hidden">{current.speaker}</span>
            <p key={index}>{current.text}</p>
          </div>
          <div className="story-sequence" aria-hidden="true">
            {episode.lines.map((_, n) => <i key={n} className={n < index ? 'is-read' : n === index ? 'is-current' : ''}>
              {n === index && auto && <b style={{ animationDuration: `${delay}ms` }} />}
            </i>)}
          </div>
          <footer>
            <button type="button" disabled={index === 0} onClick={() => move(-1)} aria-keyshortcuts="ArrowLeft">
              <CaretLeft weight="bold" /> 이전 대사
            </button>
            <button type="button" className="story-auto" aria-pressed={auto} aria-label="대사 자동 재생"
              disabled={last} onClick={() => { setAuto(value => !value); nextButton.current?.focus({ preventScroll: true }); }}>
              {auto ? <Pause weight="fill" /> : <Play weight="fill" />} 자동
            </button>
            <span className="story-key-hint">SPACE / ENTER</span>
            <button type="button" ref={nextButton} data-story-next data-dialog-initial-focus
              aria-keyshortcuts="ArrowRight Enter Space" onClick={() => move(1)}>
              {last ? (replay ? '기록으로' : '계속하기') : '다음 대사'} <ArrowRight weight="bold" />
            </button>
          </footer>
        </section>
      </>}
    </main>
  );
}

export function StoryArchiveScreen({ completedRegionIds, echoRecord, initialId, onReplay, onBack }) {
  const root = useRef(null);
  useDialogFocusTrap(root);
  const entries = availableStoryEpisodes(completedRegionIds, echoRecord);
  const campaign = entries.filter(([, episode]) => !episode.endingBit && !episode.requiresEchoClear);
  const echoes = entries.filter(([, episode]) => episode.endingBit || episode.requiresEchoClear);
  const [selected, select] = useState(initialId);
  const [activeId, episode] = entries.find(([id]) => id === selected) || entries[0];
  const echoMode = Boolean(episode.endingBit || episode.requiresEchoClear);
  const list = echoMode ? echoes : campaign;
  const activeIndex = list.findIndex(([id]) => id === activeId);

  useEffect(() => {
    root.current?.querySelector('[data-dialog-initial-focus]')?.scrollIntoView({ block: 'nearest' });
  }, [echoMode]);

  const handleKey = event => {
    if (event.key === 'Escape' && !event.repeat) { event.preventDefault(); onBack(); }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const next = (activeIndex + (event.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length;
    root.current?.querySelectorAll('.story-archive-grid button')[next]?.focus();
  };
  return (
    <main ref={root} className="story-archive" tabIndex={-1} onKeyDown={handleKey}>
      <section className="story-preview" aria-label="선택한 기록">
        <StoryArt art={episode.lines[0].art} title={episode.title} preview />
        <header>
          <button type="button" onClick={onBack}><ArrowLeft weight="bold" /> 헤이븐으로</button>
        </header>
        <div className="story-caption">
          <span>{episode.subtitle}</span>
          <h2>{episode.title}</h2>
          <button type="button" onClick={() => onReplay(activeId)}><Play weight="fill" />다시 보기</button>
        </div>
      </section>
      <section className="story-library">
        <header><span>HAVEN-09 · ARCHIVE</span><h1>작전 기록</h1></header>
        <nav aria-label="기록 분류">
          <button type="button" aria-pressed={!echoMode} onClick={() => select(campaign[0][0])}>본편 <b>{pad(campaign.length)}</b></button>
          {echoes.length > 0 && (
            <button type="button" aria-pressed={echoMode} onClick={() => select(echoes[0][0])}>
              <Broadcast weight="bold" /> 잔향 구조전 <b>{pad(echoes.length)}</b>
            </button>
          )}
        </nav>
        <div className="story-archive-grid">
          {list.map(([id, item], n) => (
            <button type="button" key={id} aria-current={id === activeId ? 'true' : undefined}
              autoFocus={id === activeId}
              data-dialog-initial-focus={id === activeId ? '' : undefined}
              onFocus={() => select(id)} onPointerEnter={event => { if (event.pointerType === 'mouse') select(id); }}
              onClick={() => onReplay(id)}>
              <img loading="lazy" src={STORY_ART[item.lines[0].art]} alt="" style={{ objectPosition: framing[item.lines[0].art] }} />
              <span><small>{item.endingBit || item.requiresEchoClear ? '' : `${pad(n + 1)}　`}{item.subtitle.split(' · ')[0]}</small><strong>{item.title}</strong></span>
              <CaretRight weight="bold" />
            </button>
          ))}
        </div>
        <p className="story-archive-note">{echoMode
          ? '처음 구조에 성공하면 유나가 합류합니다. 모은 신호에 따라 세 가지 결말을 볼 수 있습니다.'
          : '처음 해방한 구역의 기록이 여기에 남습니다. 다시 봐도 작전 진행 상황은 그대로입니다.'}</p>
      </section>
    </main>
  );
}
