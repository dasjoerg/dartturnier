import { CheckCircle2, CircleHelp, Mail, Medal, Minus, Play, Plus, RotateCcw, Shuffle, Target, Trash2, Trophy, Users } from 'lucide-react';
import { useEffect, useState } from 'react';

type Format = 'knockout' | 'round_robin';
type Player = { id: string; name: string; email: string; groupIndex: number };
type Match = {
  id: string;
  player1: Player | null;
  player2: Player | null;
  score1: number | null;
  score2: number | null;
  winnerId: string | null;
  isBye?: boolean;
};
type Round = { name: string; matches: Match[] };
type GroupTournament = {
  id: string;
  name: string;
  format: Format;
  players: Player[];
  rounds: Round[];
};
type Tournament = {
  title: string;
  groups: GroupTournament[];
  started: boolean;
  legsToWin: number;
};

type StandingRow = {
  player: Player;
  played: number;
  won: number;
  lost: number;
  legsFor: number;
  legsAgainst: number;
  points: number;
};

const STORE_KEY = 'dart-tournament-manager-v3';
const uid = () => Math.random().toString(36).slice(2, 10);
const groupLabel = (index: number) => `Gruppe ${String.fromCharCode(65 + index)}`;

function getRoundName(roundIndex: number, totalRounds: number, roundMatchCount: number): string {
  const fromEnd = totalRounds - 1 - roundIndex;
  if (fromEnd === 0) return 'Finale';
  if (fromEnd === 1) return 'Halbfinale';
  if (fromEnd === 2) return 'Viertelfinale';
  if (fromEnd === 3) return 'Achtelfinale';
  if (roundIndex === 0 && roundMatchCount > 8) return 'Vorrunde';
  return `Runde ${roundIndex + 1}`;
}

/**
 * Erzeugt einen Runden-für-Runden K.-o.-Baum:
 * In JEDER Runde spielen immer alle verfügbaren Spieler gegeneinander (Math.floor(n / 2) Spiele).
 * Bei ungerader Spielerzahl bekommt höchstens EIN einziger Spieler pro Runde ein Freilos!
 */
function makeKnockoutRounds(players: Player[]): Round[] {
  const shuffled = [...players].sort(() => Math.random() - 0.5);
  const rounds: Round[] = [];
  let count = shuffled.length;

  while (count > 1) {
    const isFirstRound = rounds.length === 0;
    const realMatchesCount = Math.floor(count / 2);
    const hasBye = count % 2 === 1;
    const matches: Match[] = [];

    for (let i = 0; i < realMatchesCount; i++) {
      matches.push({
        id: uid(),
        player1: isFirstRound ? shuffled[i * 2] : null,
        player2: isFirstRound ? shuffled[i * 2 + 1] : null,
        score1: null,
        score2: null,
        winnerId: null,
      });
    }

    if (hasBye) {
      const byePlayer = isFirstRound ? shuffled[realMatchesCount * 2] : null;
      matches.push({
        id: uid(),
        player1: byePlayer,
        player2: null,
        score1: null,
        score2: null,
        winnerId: byePlayer ? byePlayer.id : null,
        isBye: true,
      });
    }

    rounds.push({ name: '', matches });
    count = realMatchesCount + (hasBye ? 1 : 0);
  }

  rounds.forEach((r, idx) => {
    r.name = getRoundName(idx, rounds.length, r.matches.length);
  });

  return resolveKnockoutProgression(rounds);
}

function getMatchWinner(m: Match | undefined): Player | null {
  if (!m || !m.winnerId) return null;
  if (m.player1?.id === m.winnerId) return m.player1;
  if (m.player2?.id === m.winnerId) return m.player2;
  return null;
}

function resolveKnockoutProgression(inputRounds: Round[]): Round[] {
  const rounds = inputRounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => ({ ...m })),
  }));

  for (let ri = 0; ri < rounds.length; ri++) {
    const current = rounds[ri];

    if (ri > 0) {
      const prev = rounds[ri - 1];
      const advancers = prev.matches.map((m) => getMatchWinner(m));

      current.matches.forEach((m, mi) => {
        if (m.isBye) {
          const p = advancers[mi * 2] ?? null;
          m.player1 = p;
          m.player2 = null;
          m.score1 = null;
          m.score2 = null;
          m.winnerId = p ? p.id : null;
        } else {
          const p1 = advancers[mi * 2] ?? null;
          const p2 = advancers[mi * 2 + 1] ?? null;
          if (m.player1?.id !== p1?.id || m.player2?.id !== p2?.id) {
            m.player1 = p1;
            m.player2 = p2;
            m.score1 = null;
            m.score2 = null;
            m.winnerId = null;
          }
        }
      });
    } else {
      current.matches.forEach((m) => {
        if (m.isBye) {
          m.winnerId = m.player1 ? m.player1.id : null;
        }
      });
    }
  }

  return rounds;
}

function makeRoundRobinRounds(players: Player[]): Round[] {
  const list: (Player | null)[] = [...players].sort(() => Math.random() - 0.5);
  if (list.length % 2 !== 0) {
    list.push(null);
  }

  const numRounds = list.length - 1;
  const half = list.length / 2;
  const rounds: Round[] = [];

  for (let r = 0; r < numRounds; r++) {
    const matches: Match[] = [];
    for (let i = 0; i < half; i++) {
      const p1 = list[i];
      const p2 = list[list.length - 1 - i];
      if (p1 && p2) {
        matches.push({
          id: uid(),
          player1: p1,
          player2: p2,
          score1: null,
          score2: null,
          winnerId: null,
        });
      }
    }
    rounds.push({ name: `Spieltag ${r + 1}`, matches });
    list.splice(1, 0, list.pop()!);
  }

  return rounds;
}

function getRoundRobinStandings(group: GroupTournament): StandingRow[] {
  const map = new Map<string, StandingRow>();
  group.players.forEach((p) =>
    map.set(p.id, { player: p, played: 0, won: 0, lost: 0, legsFor: 0, legsAgainst: 0, points: 0 })
  );

  group.rounds.forEach((round) => {
    round.matches.forEach((m) => {
      if (!m.player1 || !m.player2 || !m.winnerId) return;
      const r1 = map.get(m.player1.id)!;
      const r2 = map.get(m.player2.id)!;
      const s1 = m.score1 ?? 0;
      const s2 = m.score2 ?? 0;

      r1.played += 1;
      r2.played += 1;
      r1.legsFor += s1;
      r1.legsAgainst += s2;
      r2.legsFor += s2;
      r2.legsAgainst += s1;

      if (m.winnerId === m.player1.id) {
        r1.won += 1;
        r1.points += 2;
        r2.lost += 1;
      } else {
        r2.won += 1;
        r2.points += 2;
        r1.lost += 1;
      }
    });
  });

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const diffA = a.legsFor - a.legsAgainst;
    const diffB = b.legsFor - b.legsAgainst;
    if (diffB !== diffA) return diffB - diffA;
    return b.legsFor - a.legsFor;
  });
}

function getGroupStandings(group: GroupTournament): Player[] {
  if (group.format === 'round_robin') {
    return getRoundRobinStandings(group).map((row) => row.player);
  }
  const finalRound = group.rounds.length - 1;
  const final = group.rounds[finalRound]?.matches[0];
  const winner = getMatchWinner(final);
  const runner = final?.winnerId
    ? final.player1?.id === final.winnerId
      ? final.player2
      : final.player1
    : null;
  const semi = group.rounds[finalRound - 1]?.matches ?? [];
  const third = semi
    .filter((m) => !m.isBye)
    .map((m) =>
      m.winnerId ? (m.player1?.id === m.winnerId ? m.player2 : m.player1) : null
    )
    .filter(Boolean) as Player[];
  return [winner, runner, ...third].filter(Boolean) as Player[];
}

function isGroupCompleted(group: GroupTournament): boolean {
  if (group.players.length < 2) return true;
  if (group.format === 'knockout') {
    return !!group.rounds.at(-1)?.matches[0]?.winnerId;
  }
  return group.rounds.every((r) => r.matches.every((m) => !!m.winnerId));
}

function updateGroupScore(
  group: GroupTournament,
  roundIndex: number,
  matchIndex: number,
  score1: number,
  score2: number,
  legsToWin: number
): GroupTournament {
  const rounds = group.rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => ({ ...m })),
  }));
  const match = rounds[roundIndex].matches[matchIndex];
  match.score1 = score1;
  match.score2 = score2;
  match.winnerId =
    score1 >= legsToWin
      ? match.player1?.id ?? null
      : score2 >= legsToWin
        ? match.player2?.id ?? null
        : null;

  if (group.format === 'knockout') {
    return { ...group, rounds: resolveKnockoutProgression(rounds) };
  }

  return { ...group, rounds };
}

function App() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('Dart-Turnier');
  const [legsToWin, setLegsToWin] = useState(3);
  const [format, setFormat] = useState<Format>('knockout');
  const [groupCount, setGroupCount] = useState(1);
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [tab, setTab] = useState<'turnier' | 'ergebnisse'>('turnier');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        setPlayers(data.players ?? []);
        setTournament(data.tournament ?? null);
        setTitle(data.title ?? 'Dart-Turnier');
        setLegsToWin(data.legsToWin ?? 3);
        setFormat(data.format ?? 'knockout');
        setGroupCount(data.groupCount ?? 1);
      }
    } catch {
      /* ignore invalid local state */
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ players, tournament, title, legsToWin, format, groupCount })
    );
  }, [players, tournament, title, legsToWin, format, groupCount]);

  const allPlayers = tournament
    ? tournament.groups.flatMap((g) => g.players)
    : players;
  const emailCount = allPlayers.filter((p) => p.email.trim()).length;
  const allCompleted = !!tournament && tournament.groups.every(isGroupCompleted);

  function addPlayer(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    if (players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
      setNotice('Diesen Spielernamen gibt es bereits.');
      return;
    }
    const counts = Array.from({ length: groupCount }, (_, i) =>
      players.filter((p) => p.groupIndex === i).length
    );
    const smallestGroup = counts.indexOf(Math.min(...counts));

    setPlayers([
      ...players,
      { id: uid(), name: clean, email: email.trim(), groupIndex: smallestGroup },
    ]);
    setName('');
    setEmail('');
    setNotice('Spieler hinzugefügt.');
  }

  function removePlayer(id: string) {
    setPlayers(players.filter((p) => p.id !== id));
  }

  function changeGroupCount(newCount: number) {
    const clamped = Math.max(1, Math.min(8, newCount));
    setGroupCount(clamped);
    setPlayers((prev) =>
      prev.map((p, idx) =>
        p.groupIndex >= clamped ? { ...p, groupIndex: idx % clamped } : p
      )
    );
  }

  function shuffleIntoGroups() {
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    setPlayers(
      shuffled.map((p, idx) => ({
        ...p,
        groupIndex: idx % groupCount,
      }))
    );
    setNotice('Spieler zufällig auf die Gruppen verteilt.');
  }

  function setPlayerGroup(playerId: string, groupIdx: number) {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, groupIndex: groupIdx } : p))
    );
  }

  function start() {
    if (players.length < groupCount * 2) {
      setNotice(`Für ${groupCount} Gruppe(n) werden mindestens ${groupCount * 2} Spieler benötigt (min. 2 pro Gruppe).`);
      return;
    }

    const groups: GroupTournament[] = [];
    for (let i = 0; i < groupCount; i++) {
      const groupPlayers = players.filter((p) => p.groupIndex === i);
      if (groupPlayers.length < 2) {
        setNotice(`In ${groupLabel(i)} sind weniger als 2 Spieler. Bitte Gruppen neu verteilen.`);
        return;
      }
      groups.push({
        id: uid(),
        name: groupLabel(i),
        format,
        players: groupPlayers,
        rounds:
          format === 'knockout'
            ? makeKnockoutRounds(groupPlayers)
            : makeRoundRobinRounds(groupPlayers),
      });
    }

    setTournament({
      title: title.trim() || 'Dart-Turnier',
      groups,
      started: true,
      legsToWin,
    });
    setActiveGroupIdx(0);
    setTab('turnier');
    setNotice('Turnier wurde ausgelost!');
  }

  function reset() {
    if (!confirm('Turnier und Ergebnisse wirklich zurücksetzen?')) return;
    setTournament(null);
    setActiveGroupIdx(0);
    setNotice('Turnier zurückgesetzt.');
  }

  function sendResults() {
    if (!tournament || !allCompleted) {
      setNotice('Es sind noch nicht alle Gruppen abgeschlossen.');
      return;
    }
    const recipients = allPlayers.map((p) => p.email.trim()).filter(Boolean);
    if (!recipients.length) {
      setNotice('Es wurden keine E-Mail-Adressen hinterlegt.');
      return;
    }

    const lines = [`${tournament.title} – Endergebnisse`, ''];
    tournament.groups.forEach((g) => {
      const st = getGroupStandings(g);
      if (tournament.groups.length > 1) {
        lines.push(`=== ${g.name} ===`);
      }
      lines.push(`1. Platz: ${st[0]?.name ?? '–'}`);
      lines.push(`2. Platz: ${st[1]?.name ?? '–'}`);
      st.slice(2).forEach((p, idx) => lines.push(`${idx + 3}. Platz: ${p.name}`));
      lines.push('');
    });
    lines.push('Vielen Dank an alle Teilnehmer!');

    const subject = encodeURIComponent(`${tournament.title} – Endergebnis`);
    const body = encodeURIComponent(lines.join('\n'));
    window.location.href = `mailto:?bcc=${encodeURIComponent(recipients.join(','))}&subject=${subject}&body=${body}`;
    setNotice(`E-Mail-Entwurf für ${recipients.length} Empfänger geöffnet.`);
  }

  function applyScore(groupIdx: number, ri: number, mi: number, side: 1 | 2, newVal: number) {
    if (!tournament) return;
    const group = tournament.groups[groupIdx];
    const m = group.rounds[ri].matches[mi];
    const otherScore = side === 1 ? (m.score2 ?? 0) : (m.score1 ?? 0);
    const maxScore = otherScore >= tournament.legsToWin ? tournament.legsToWin - 1 : tournament.legsToWin;
    const clamped = Math.max(0, Math.min(maxScore, newVal));

    const s1 = side === 1 ? clamped : (m.score1 ?? 0);
    const s2 = side === 2 ? clamped : (m.score2 ?? 0);

    const updatedGroup = updateGroupScore(group, ri, mi, s1, s2, tournament.legsToWin);
    const updatedGroups = tournament.groups.map((g, idx) =>
      idx === groupIdx ? updatedGroup : g
    );
    setTournament({ ...tournament, groups: updatedGroups });
  }

  const currentGroup = tournament?.groups[activeGroupIdx] ?? tournament?.groups[0];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Target size={29} />
          </div>
          <div>
            <div className="brand-title">
              DART <span>TOURNAMENT</span>
            </div>
            <div className="brand-sub">MANAGER</div>
          </div>
        </div>
        <nav>
          <button
            className={tab === 'turnier' ? 'nav-active' : ''}
            onClick={() => setTab('turnier')}
          >
            <Trophy size={17} /> Turnier
          </button>
          <button
            className={tab === 'ergebnisse' ? 'nav-active' : ''}
            onClick={() => setTab('ergebnisse')}
          >
            <Medal size={17} /> Ergebnisse
          </button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div>
            <span className="eyebrow">TURNIER ORGANISIEREN. SPASS HABEN.</span>
            <h1>{tournament?.title ?? 'Dein Dart-Turnier.'}</h1>
            <p>Spieler eintragen, Format & Gruppen wählen und Ergebnisse live verfolgen.</p>
          </div>
          <div className="hero-stat">
            <Trophy size={25} />
            <strong>{allPlayers.length} Spieler</strong>
            <small>
              {allCompleted
                ? 'Alle Gruppen beendet'
                : tournament
                  ? `${tournament.groups.length} ${tournament.groups.length === 1 ? 'Gruppe' : 'Gruppen'} aktiv`
                  : 'Bereit zum Start'}
            </small>
          </div>
        </section>

        {notice && (
          <div className="notice" role="status">
            <CheckCircle2 size={17} />
            {notice}
            <button onClick={() => setNotice('')} aria-label="Meldung schließen">
              ×
            </button>
          </div>
        )}

        {tab === 'turnier' ? (
          <div className="layout">
            <aside className="panel players-panel">
              <div className="panel-heading">
                <div className="heading-icon">
                  <Users />
                </div>
                <div>
                  <h2>Setup & Spieler</h2>
                  <p>Teilnehmer, Modus und Gruppen verwalten</p>
                </div>
              </div>

              {!tournament && (
                <>
                  <form onSubmit={addPlayer} className="player-form">
                    <label>
                      Spielername
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="z. B. Max Mustermann"
                        required
                        maxLength={40}
                      />
                    </label>
                    <label>
                      E-Mail-Adresse <span>(optional)</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="max@beispiel.de"
                        maxLength={100}
                      />
                    </label>
                    <button className="primary full" type="submit">
                      <Plus size={18} /> Spieler hinzufügen
                    </button>
                  </form>

                  <div className="settings">
                    <label>
                      Turniername
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Dart-Turnier"
                      />
                    </label>
                    <label>
                      Turnierformat
                      <select
                        value={format}
                        onChange={(e) => setFormat(e.target.value as Format)}
                      >
                        <option value="knockout">K.-o.-System (Single Elimination)</option>
                        <option value="round_robin">Jeder gegen Jeden (Liga-Modus)</option>
                      </select>
                    </label>
                    <label>
                      Spielmodus
                      <select
                        value={legsToWin}
                        onChange={(e) => setLegsToWin(Number(e.target.value))}
                      >
                        <option value={1}>Best of 1 (1 Leg zum Sieg)</option>
                        <option value={2}>Best of 3 (2 Legs zum Sieg)</option>
                        <option value={3}>Best of 5 (3 Legs zum Sieg)</option>
                        <option value={4}>Best of 7 (4 Legs zum Sieg)</option>
                        <option value={5}>Best of 9 (5 Legs zum Sieg)</option>
                      </select>
                    </label>
                    <label>
                      Anzahl Gruppen (eigenständige Turniere)
                      <div className="stepper-control">
                        <button
                          type="button"
                          className="step-btn"
                          onClick={() => changeGroupCount(groupCount - 1)}
                          disabled={groupCount <= 1}
                          aria-label="Weniger Gruppen"
                        >
                          <Minus size={18} />
                        </button>
                        <span className="stepper-value">
                          {groupCount} {groupCount === 1 ? 'Gruppe' : 'Gruppen'}
                        </span>
                        <button
                          type="button"
                          className="step-btn"
                          onClick={() => changeGroupCount(groupCount + 1)}
                          disabled={groupCount >= 8}
                          aria-label="Mehr Gruppen"
                        >
                          <Plus size={18} />
                        </button>
                      </div>
                    </label>
                  </div>

                  <div className="player-list-head">
                    <strong>Teilnehmerliste ({players.length})</strong>
                    {groupCount > 1 && players.length > 1 && (
                      <button
                        type="button"
                        className="text-action"
                        onClick={shuffleIntoGroups}
                        title="Spieler zufällig auf Gruppen mischen"
                      >
                        <Shuffle size={14} /> Zufällig mischen
                      </button>
                    )}
                  </div>

                  <div className="player-list">
                    {players.length === 0 ? (
                      <div className="empty-small">Noch keine Spieler eingetragen.</div>
                    ) : (
                      players.map((p) => (
                        <div className="player-row" key={p.id}>
                          <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
                          <div className="player-info">
                            <strong>{p.name}</strong>
                            <small>{p.email || 'Keine E-Mail'}</small>
                          </div>
                          {groupCount > 1 && (
                            <select
                              className="group-select"
                              aria-label={`Gruppe für ${p.name}`}
                              value={p.groupIndex}
                              onChange={(e) => setPlayerGroup(p.id, Number(e.target.value))}
                            >
                              {Array.from({ length: groupCount }, (_, idx) => (
                                <option key={idx} value={idx}>
                                  {groupLabel(idx)}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            className="icon-button danger"
                            onClick={() => removePlayer(p.id)}
                            aria-label={`${p.name} entfernen`}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <button className="success full start-button" onClick={start}>
                    <Play size={19} fill="currentColor" /> Turnier auslosen & starten
                  </button>
                </>
              )}

              {tournament && (
                <>
                  <div className="locked-note">
                    <CheckCircle2 size={18} /> Auslosung abgeschlossen (
                    {tournament.groups[0]?.format === 'knockout'
                      ? 'K.-o.-System'
                      : 'Jeder gegen Jeden'}
                    ).
                  </div>
                  <div className="player-list">
                    {tournament.groups.map((g) => (
                      <div key={g.id} className="locked-group-block">
                        {tournament.groups.length > 1 && (
                          <div className="locked-group-title">{g.name}</div>
                        )}
                        {g.players.map((p) => (
                          <div className="player-row" key={p.id}>
                            <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
                            <div className="player-info">
                              <strong>{p.name}</strong>
                              <small>{p.email || 'Keine E-Mail'}</small>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <button className="secondary full" onClick={reset}>
                    <RotateCcw size={17} /> Neues Turnier starten
                  </button>
                </>
              )}

              <div className="privacy-note">
                <CircleHelp size={15} /> Daten bleiben auf diesem Gerät gespeichert.
              </div>
            </aside>

            <section className="panel bracket-panel">
              <div className="panel-heading bracket-heading">
                <div className="heading-icon gold">
                  <Trophy />
                </div>
                <div>
                  <h2>
                    {currentGroup
                      ? `${currentGroup.name} – ${currentGroup.format === 'knockout' ? 'Turnierbaum' : 'Spielplan & Tabelle'}`
                      : 'Turnierübersicht'}
                  </h2>
                  <p>
                    {tournament
                      ? 'Ergebnisse per + / – oder Direkteingabe eintragen'
                      : 'Nach dem Start erscheint hier die Auslosung'}
                  </p>
                </div>
                <span className="live-tag">{tournament ? '● LIVE' : 'BEREIT'}</span>
              </div>

              {tournament && tournament.groups.length > 1 && (
                <div className="group-tabs" role="tablist">
                  {tournament.groups.map((g, idx) => (
                    <button
                      key={g.id}
                      role="tab"
                      aria-selected={activeGroupIdx === idx}
                      className={`group-tab ${activeGroupIdx === idx ? 'active' : ''}`}
                      onClick={() => setActiveGroupIdx(idx)}
                    >
                      {g.name} {isGroupCompleted(g) ? '✓' : ''}
                    </button>
                  ))}
                </div>
              )}

              {!currentGroup ? (
                <div className="empty-bracket">
                  <div className="empty-target">
                    <Target size={48} />
                  </div>
                  <h3>Das Turnier wartet auf dich</h3>
                  <p>
                    Füge Spieler hinzu, wähle Format und Gruppenanzahl und starte die Auslosung.
                  </p>
                </div>
              ) : (
                <>
                  {currentGroup.format === 'round_robin' && (
                    <div className="standings-table-wrap">
                      <table className="standings-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Spieler</th>
                            <th>Sp</th>
                            <th>S</th>
                            <th>N</th>
                            <th>Legs</th>
                            <th>Diff</th>
                            <th>Pkt</th>
                          </tr>
                        </thead>
                        <tbody>
                          {getRoundRobinStandings(currentGroup).map((row, idx) => {
                            const diff = row.legsFor - row.legsAgainst;
                            return (
                              <tr key={row.player.id}>
                                <td>{idx + 1}.</td>
                                <td>
                                  <strong>{row.player.name}</strong>
                                </td>
                                <td>{row.played}</td>
                                <td>{row.won}</td>
                                <td>{row.lost}</td>
                                <td>
                                  {row.legsFor}:{row.legsAgainst}
                                </td>
                                <td>{diff > 0 ? `+${diff}` : diff}</td>
                                <td>
                                  <strong>{row.points}</strong>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="bracket-scroll">
                    <div
                      className="bracket-grid"
                      style={{
                        gridTemplateColumns: `repeat(${currentGroup.rounds.length}, minmax(260px, 1fr))`,
                      }}
                    >
                      {currentGroup.rounds.map((round, ri) => (
                        <div className="round-column" key={ri}>
                          <div className="round-title">{round.name}</div>
                          <div
                            className="matches"
                            style={
                              { '--match-count': round.matches.length } as React.CSSProperties
                            }
                          >
                            {round.matches.map((m, mi) => (
                              <article
                                className={`match-card ${m.winnerId ? 'match-done' : ''}`}
                                key={m.id}
                              >
                                <div className="match-label">
                                  {m.isBye ? 'FREILOS' : `SPIEL ${mi + 1}`}
                                </div>
                                {([1, 2] as const).map((side) => {
                                  if (m.isBye && side === 2) return null;
                                  const p = side === 1 ? m.player1 : m.player2;
                                  const score = side === 1 ? m.score1 : m.score2;
                                  const isWinner = !!p && m.winnerId === p.id;
                                  const canEdit = !m.isBye && !!p && !!m.player1 && !!m.player2;

                                  return (
                                    <div
                                      className={`match-player ${isWinner ? 'is-winner' : ''}`}
                                      key={side}
                                    >
                                      <span
                                        className="match-name"
                                        title={p?.name ?? 'Noch offen'}
                                      >
                                        {p?.name ?? <i>Noch offen</i>}
                                      </span>

                                      {canEdit ? (
                                        <div className="mobile-score-control">
                                          <button
                                            type="button"
                                            className="score-btn"
                                            aria-label={`Ein Leg abziehen für ${p.name}`}
                                            onClick={() =>
                                              applyScore(
                                                activeGroupIdx,
                                                ri,
                                                mi,
                                                side,
                                                (score ?? 0) - 1
                                              )
                                            }
                                            disabled={(score ?? 0) <= 0}
                                          >
                                            <Minus size={15} />
                                          </button>
                                          <input
                                            aria-label={`Legs ${p.name}`}
                                            type="number"
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            min="0"
                                            max="99"
                                            value={score ?? ''}
                                            placeholder="0"
                                            onFocus={(e) => e.target.select()}
                                            onChange={(e) =>
                                              applyScore(
                                                activeGroupIdx,
                                                ri,
                                                mi,
                                                side,
                                                e.target.value === '' ? 0 : Number(e.target.value)
                                              )
                                            }
                                          />
                                          <button
                                            type="button"
                                            className="score-btn"
                                            aria-label={`Ein Leg hinzufügen für ${p.name}`}
                                            onClick={() =>
                                              applyScore(
                                                activeGroupIdx,
                                                ri,
                                                mi,
                                                side,
                                                (score ?? 0) + 1
                                              )
                                            }
                                            disabled={
                                              (score ?? 0) >= tournament!.legsToWin ||
                                              !!m.winnerId
                                            }
                                          >
                                            <Plus size={15} />
                                          </button>
                                        </div>
                                      ) : (
                                        <span className="score">
                                          {score ?? (isWinner ? '✓' : '–')}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                                {m.winnerId && (
                                  <div className="match-status">
                                    {m.isBye
                                      ? `${m.player1?.name} direkt weiter (Freilos)`
                                      : `${m.player1?.id === m.winnerId ? m.player1.name : m.player2?.name} gewinnt`}
                                  </div>
                                )}
                              </article>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="bracket-hint">
                      Tipp: Nutze auf dem Smartphone die großen + / – Tasten, um Legs schnell
                      einzutragen.
                    </p>
                  </div>
                </>
              )}
            </section>
          </div>
        ) : (
          <section className="panel results-panel">
            <div className="panel-heading">
              <div className="heading-icon gold">
                <Medal />
              </div>
              <div>
                <h2>Turnierergebnisse</h2>
                <p>Platzierungen und Abschlussübersicht je Gruppe</p>
              </div>
            </div>

            {!tournament ? (
              <div className="empty-bracket">
                <Trophy size={46} />
                <h3>Noch kein Turnier vorhanden</h3>
                <p>Starte zuerst ein Turnier, um Ergebnisse zu sehen.</p>
              </div>
            ) : (
              <>
                {tournament.groups.map((g) => {
                  const st = getGroupStandings(g);
                  return (
                    <div key={g.id} className="group-result-block">
                      {tournament.groups.length > 1 && (
                        <h3 className="group-result-heading">
                          {g.name} ({isGroupCompleted(g) ? 'Abgeschlossen' : 'Läuft noch'})
                        </h3>
                      )}
                      <div className="podium">
                        {st.slice(0, 3).map((p, i) => (
                          <div className={`podium-place place-${i + 1}`} key={p.id}>
                            <div className="podium-medal">
                              {i === 0 ? '🏆' : i === 1 ? '🥈' : '🥉'}
                            </div>
                            <strong>{p.name}</strong>
                            <span>{i + 1}. Platz</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                <div className="result-summary">
                  <div>
                    <span>Teilnehmer gesamt</span>
                    <strong>{allPlayers.length}</strong>
                  </div>
                  <div>
                    <span>Gruppen</span>
                    <strong>{tournament.groups.length}</strong>
                  </div>
                  <div>
                    <span>Status</span>
                    <strong>{allCompleted ? 'Abgeschlossen' : 'Läuft'}</strong>
                  </div>
                </div>

                <div className="email-box">
                  <div className="email-icon">
                    <Mail />
                  </div>
                  <div className="email-copy">
                    <h3>Ergebnisse per E-Mail versenden</h3>
                    <p>
                      {allCompleted
                        ? `Der Ergebnisbericht wird als E-Mail-Entwurf an ${emailCount} hinterlegte Adresse(n) vorbereitet.`
                        : 'Der Versand wird freigeschaltet, sobald alle Gruppen entschieden sind.'}
                    </p>
                  </div>
                  <button
                    className="primary"
                    onClick={sendResults}
                    disabled={!allCompleted || emailCount === 0}
                  >
                    <Mail size={17} /> E-Mail vorbereiten
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        <footer>
          <span>© {new Date().getFullYear()} Dart Tournament Manager</span>
          <span>Einfach. Übersichtlich. Treffsicher.</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
