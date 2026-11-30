import { atWar, coalitionTargets, personality, reputation, warScore } from './diplomacy.js';
import {
  effectiveDifficulty,
  ensureLeaders,
  publicObservation,
  type Difficulty,
  type PublicObservation,
} from './leaders.js';
import {
  budgetCost,
  hasPact,
  openEdge,
  order,
  seat,
  supplyRoute,
  tradeUnitPrice,
  type Army,
  type Game,
} from './rules.js';

export function desiredArmySize(g: Game, id: number) {
  const n = g.nations[id],
    land = g.world.regions.filter((r) => r.owner === id);
  if (!land.length) return 0;
  let totalPop = 0,
    neighborThreat = 0;
  const seenNeighbors = new Set<number>();
  for (const r of land) {
    totalPop += g.provinces[r.id].population;
    for (const v of r.neighbors) {
      const other = g.world.regions[v].owner;
      if (other !== id && !seenNeighbors.has(other) && !hasPact(g, id, other, ['alliance', 'peace', 'truce'])) {
        seenNeighbors.add(other);
        const factor = atWar(g, id, other) ? 1 : 0.55;
        neighborThreat += g.nations[other].armies.reduce((s, a) => s + a.troops, 0) * factor;
      }
    }
  }
  const popCap = Math.floor(totalPop * 0.08);
  const grainCap = Math.max(90, Math.floor(n.grain * 0.85) + land.length * 18);
  const target = Math.max(100, Math.round(land.length * 28 + neighborThreat * 0.45));
  return Math.min(1600, popCap, grainCap, target);
}

interface FrontCandidate {
  home: number;
  target: number;
  host: number;
  distance: number;
  resistance: number;
  score: number;
  commercial: boolean;
  viaPassage?: boolean;
}

function provinceResistance(g: Game, target: number, obs: PublicObservation): number {
  const r = g.world.regions[target];
  const troops = obs.provinceTroops[target];
  const fort = (g.provinces[target].buildings.fort ?? 0) * 12;
  const terrainMod = r.terrain === '山地' ? 1.22 : r.terrain === '丘陵' ? 1.1 : 1;
  return (22 + fort + troops * 1.12) * terrainMod;
}

function collectFrontCandidates(
  g: Game,
  id: number,
  army: Army,
  canExpand: boolean,
  allyFoes: Set<number>,
  obs: PublicObservation,
  diff: Difficulty,
  maxCount: number,
): FrontCandidate[] {
  const profile = personality(g, id),
    regions = g.world.regions;
  const n = g.nations[id],
    strength = obs.nationTroops[id];
  const steps = new Int16Array(regions.length);
  steps.fill(-1);
  steps[army.region] = 0;
  const queue = [army.region];
  const list: FrontCandidate[] = [];
  const seenTargets = new Set<number>();

  for (let i = 0; i < queue.length; i++) {
    const home = queue[i],
      distance = steps[home];
    if (diff === 'easy' && distance >= 1) continue;
    const homeOwner = regions[home].owner;
    const canTransit = homeOwner === id || (diff !== 'easy' && hasPact(g, id, homeOwner, ['passage', 'alliance']));
    if (!canTransit) continue;
    for (const target of regions[home].neighbors) {
      if (!openEdge(g, home, target)) continue;
      const r = regions[target],
        host = r.owner;
      if (host === id || (diff !== 'easy' && hasPact(g, id, host, ['passage', 'alliance']) && !atWar(g, id, host))) {
        if (steps[target] < 0 && (host === id || distance < 2)) {
          steps[target] = distance + 1;
          queue.push(target);
        }
        if (host === id) continue;
      }
      if (hasPact(g, id, host, ['alliance', 'peace', 'truce', 'marriage', 'vassal'])) continue;
      if (seenTargets.has(target)) continue;

      const hostile = atWar(g, id, host),
        relation = n.relations[host],
        helpsAlly = allyFoes.has(host);
      const commercial = hasPact(g, id, host, ['trade', 'passage']);
      if (commercial) {
        const rival = g.nations[host],
          theirForce = obs.nationTroops[host];
        const threatenedStores = n.grain < 80 && rival.grain > n.grain * 2;
        const overpowering = strength > Math.max(100, theirForce * 1.8) && relation < 60;
        if (!canExpand || profile !== '扩张' || g.turn < 16 || reputation(n) < 48 || (!threatenedStores && !overpowering))
          continue;
      } else if (!hostile && !helpsAlly && (!canExpand || relation > (profile === '扩张' ? 57 : profile === '商贸' ? 44 : 40))) {
        continue;
      } else if (helpsAlly && !hostile && (!canExpand || relation > 68)) {
        continue;
      }

      const resistance = provinceResistance(g, target, obs);
      let strategic = r.hub ? 6 : r.port ? 3 : 0;
      if (profile === '扩张') strategic += r.hub || r.port ? 5 : 2;
      if (profile === '商贸') strategic += r.port ? 10 : r.hub ? 6 : 0;
      if (profile === '守成') strategic += r.terrain === '山地' || r.terrain === '河谷' ? 6 : 0;
      if (obs.nearVictoryNations.includes(host) && !hasPact(g, id, host, ['alliance', 'peace', 'truce'])) {
        strategic += 12;
      }
      if (n.leader?.goal?.targetRegion === target) strategic += 8;

      const score =
        (hostile ? 150 : helpsAlly ? 55 : 0) +
        strategic -
        distance * 8 -
        Math.max(0, resistance - army.troops) * 0.7 -
        relation * 0.35 -
        (commercial ? 80 : 0);

      seenTargets.add(target);
      list.push({
        home: homeOwner === id ? home : army.region,
        target,
        host,
        distance,
        resistance,
        score,
        commercial,
        viaPassage: homeOwner !== id,
      });
    }
  }
  list.sort((a, b) => b.score - a.score);
  return list.slice(0, maxCount);
}

function evaluateFlankRisk(g: Game, id: number, obs: PublicObservation): number {
  let maxRisk = 0;
  for (const r of g.world.regions) {
    if (r.owner !== id) continue;
    for (const v of r.neighbors) {
      const other = g.world.regions[v].owner;
      if (other !== id && !hasPact(g, id, other, ['alliance', 'peace', 'truce'])) {
        const threat = obs.provinceTroops[v];
        if (atWar(g, id, other) || threat > 70) {
          maxRisk = Math.max(maxRisk, threat);
        }
      }
    }
  }
  return maxRisk;
}

function updateLeaderGoal(
  g: Game,
  id: number,
  land: number[],
  obs: PublicObservation,
  front: FrontCandidate | undefined,
) {
  const n = g.nations[id];
  const leader = n.leader!;
  const capital = seat(g, id);
  const profile = personality(g, id);
  const regions = g.world.regions;

  // 1. Check urgent capital/core threat from publicly visible approaches or adjacent hostile forces
  const visibleThreat =
    capital >= 0 ? obs.visibleApproaches.get(capital)?.[0] : undefined;
  if (visibleThreat) {
    const foeName = g.world.countries[visibleThreat.fromNation]?.name ?? '敌军';
    leader.goal = {
      kind: 'defend',
      targetRegion: capital,
      targetNation: visibleThreat.fromNation,
      since: g.turn,
      reason: `${foeName}兵临治所，回防固守`,
    };
    leader.intent = `${foeName}正逼近${regions[capital].name}，优先回防保境`;
    leader.intentDetail = `处事作风：${leader.style}。${leader.intent}。`;
    return;
  }

  // 2. Check blocked trade route
  const blockedTrade = g.trades.find((t) => (t.buyer === id || t.seller === id) && t.blocked !== null);
  if (blockedTrade && blockedTrade.blocked !== null && regions[blockedTrade.blocked]) {
    const bName = regions[blockedTrade.blocked].name;
    const partnerId = blockedTrade.buyer === id ? blockedTrade.seller : blockedTrade.buyer;
    leader.goal = {
      kind: 'trade_route',
      targetRegion: blockedTrade.blocked,
      targetNation: partnerId,
      since: g.turn,
      reason: `商路受阻于${bName}，寻求通行或改线`,
    };
    leader.intent = `商队受阻于${bName}，正寻求通行或开辟替代商路`;
    leader.intentDetail = `处事作风：${leader.style}。与${g.world.countries[partnerId]?.name ?? '邻邦'}贸易受阻，正在调整路线。`;
    return;
  }

  // 3. Clear achieved or stale goal (>= 6 turns without capture/change)
  if (leader.goal) {
    const achieved =
      leader.goal.kind === 'conquer' &&
      leader.goal.targetRegion !== undefined &&
      regions[leader.goal.targetRegion]?.owner === id;
    const stale = g.turn - leader.goal.since >= 6;
    if (achieved || stale) delete leader.goal;
  }

  // 4. Pick or refresh concrete strategic goal
  if (front) {
    const tName = regions[front.target].name;
    const hName = g.world.countries[front.host].name;
    leader.goal = {
      kind: 'conquer',
      targetRegion: front.target,
      targetNation: front.host,
      since: leader.goal?.targetRegion === front.target ? leader.goal.since : g.turn,
      reason:
        profile === '商贸'
          ? `经略${tName}以通要津`
          : profile === '守成'
            ? `稳固边疆并图${tName}`
            : `集结兵力图取${hName}·${tName}`,
    };
    leader.intent = front.viaPassage
      ? `拟借道趋向${tName}，正与周边交涉`
      : `正在整备兵粮，关注${hName}边境（${tName}一带）`;
    leader.intentDetail = `处事作风：${leader.style}。${leader.goal.reason}。`;
    return;
  }

  // 5. Fallback peaceful/recovery intent
  const nearRival = obs.nearVictoryNations.find((x) => x !== id && seat(g, x) >= 0);
  if (nearRival !== undefined) {
    const rName = g.world.countries[nearRival].name;
    leader.intent = `戒备${rName}坐大，寻盟固边以保均势`;
    leader.intentDetail = `处事作风：${leader.style}。${rName}疆域渐广，正在评估结盟与边防。`;
    return;
  }
  const activeTrade = g.trades.find((t) => t.buyer === id || t.seller === id);
  if (activeTrade) {
    const pId = activeTrade.buyer === id ? activeTrade.seller : activeTrade.buyer;
    leader.intent = `与${g.world.countries[pId].name}保持互市，休养积谷`;
    leader.intentDetail = `处事作风：${leader.style}。当前优先履约通商与充实仓廪。`;
  } else {
    leader.intent =
      n.grain < land.length * 25
        ? '粮储偏紧，暂以休养积谷、求购粮食为先'
        : profile === '商贸'
          ? '寻觅通商与过境伙伴，拓展财货之利'
          : '整备地方工程与守军，静待时机';
    leader.intentDetail = `处事作风：${leader.style}。${leader.intent}。`;
  }
}

export function planDiplomacy(g: Game, id: number) {
  if (g.world.options.scenario === 'tutorial' && !g.story?.ended) return;
  ensureLeaders(g);
  const n = g.nations[id],
    capital = seat(g, id);
  if (!n || capital < 0) return;

  const land = g.world.regions.filter((r) => r.owner === id).map((r) => r.id);
  if (!land.length) return;
  const diff = effectiveDifficulty(g, id);
  const profile = personality(g, id);
  const style = n.leader?.style ?? '守诺';
  const obs = publicObservation(g, id);

  // Easy AI checks urgent counter-subvert warning only, otherwise keeps diplomacy minimal
  const warnedOp = (g.operations ?? []).find(
    (op) => op.kind === 'subvert' && op.targetNation === id && op.warned && op.targetRegion !== undefined,
  );
  if (warnedOp && warnedOp.targetRegion !== undefined && n.gold >= 30) {
    if (order(g, { type: 'counterSubvert', region: warnedOp.targetRegion }, id).ok) return;
  }
  if (diff === 'easy') return;

  // Find reachable foreign countries (adjacent or 2-step via passage)
  const neighbors = new Set<number>();
  for (const rid of land) {
    for (const v of g.world.regions[rid].neighbors) {
      const owner = g.world.regions[v].owner;
      if (owner !== id && seat(g, owner) >= 0) neighbors.add(owner);
    }
  }
  if ((diff === 'hard' || diff === 'expert') && (g.turn + id) % 6 === 0) {
    const wonWar = (g.wars ?? []).find(
      (w) => (w.a === id || w.b === id) && g.turn - w.since >= 10 && warScore(g, id, w.a === id ? w.b : w.a) >= 28,
    );
    if (wonWar) {
      const enemy = wonWar.a === id ? wonWar.b : wonWar.a;
      const askGold = Math.min(80, Math.floor(g.nations[enemy].gold * 0.4));
      if (askGold >= 25 && n.gold >= 20 && order(g, { type: 'treaty', partner: enemy, kind: 'peace', demandGold: askGold }, id).ok) return;
    }
  }
  const candidates = [...neighbors].filter((other) => !atWar(g, id, other));
  if (!candidates.length) return;

  // Score partners for trade/passage/alliance considering conduct style ('守诺' vs '务实')
  const scored = candidates.map((other) => {
    const rel = n.relations[other];
    const hasTrade = hasPact(g, id, other, ['trade']);
    const hasPass = hasPact(g, id, other, ['passage']);
    const hasAlly = hasPact(g, id, other, ['alliance']);
    const oldTrade = g.treaties.find(
      (t) => t.kind === 'trade' && ((t.a === id && t.b === other) || (t.b === id && t.a === other)),
    );
    const otherNation = g.nations[other];
    const commonThreat = (g.wars ?? []).some(
      (w) =>
        ((w.a === id || w.b === id) && (atWar(g, other, w.a === id ? w.b : w.a) || otherNation.relations[w.a === id ? w.b : w.a] < 35)) ||
        obs.nearVictoryNations.some((v) => v !== id && v !== other && !hasPact(g, other, v, ['alliance'])),
    );
    let score = rel + (otherNation.grain > 180 ? 12 : 0) + (commonThreat ? 18 : 0);
    if (oldTrade) {
      score += style === '守诺' ? 24 : -4;
    } else if (style === '务实' && !hasTrade) {
      score += 10;
    }
    if (hasAlly) score += 10;
    return { other, rel, hasTrade, hasPass, hasAlly, oldTrade, commonThreat, score };
  });
  scored.sort((a, b) => b.score - a.score);

  // 1. Handle blocked trade route by requesting passage with the blocking owner
  const blocked = g.trades.find((t) => (t.buyer === id || t.seller === id) && t.blocked !== null);
  if (blocked && blocked.blocked !== null && g.world.regions[blocked.blocked]) {
    const blocker = g.world.regions[blocked.blocked].owner;
    if (blocker !== id && !atWar(g, id, blocker) && !hasPact(g, id, blocker, ['passage', 'alliance'])) {
      if (n.relations[blocker] >= 33 && n.gold >= 30) {
        order(g, { type: 'treaty', partner: blocker, kind: 'passage' }, id);
        return;
      }
      if (n.relations[blocker] < 33 && n.gold >= 50) {
        order(g, { type: 'gift', partner: blocker, resource: 'gold', amount: 25 }, id);
        return;
      }
    }
  }

  // 2. React to common threat / near-victory balancing (alliance & coalition)
  const top = scored[0];
  if (!top) return;
  const cTargets = coalitionTargets(g, id);
  if (cTargets.length && n.gold >= 50 && (g.turn + id) % 4 === 0) {
    const hegemon = cTargets[0].nation;
    const allyCand = scored.find(
      (s) => s.other !== hegemon && !hasPact(g, s.other, hegemon, ['alliance', 'vassal']) && !hasPact(g, id, s.other, ['coalition']),
    );
    if (allyCand && order(g, { type: 'treaty', partner: allyCand.other, kind: 'coalition', against: hegemon }, id).ok) return;
  }
  if (top.commonThreat && top.rel >= 58 && !top.hasAlly && n.gold >= 40) {
    if (order(g, { type: 'treaty', partner: top.other, kind: 'alliance' }, id).ok) return;
  }
  if (
    profile !== '扩张' &&
    (g.turn + id) % 10 === 0 &&
    n.gold >= 130 &&
    reputation(n) >= 52 &&
    !g.treaties.some((t) => t.kind === 'marriage' && (t.a === id || t.b === id))
  ) {
    const bride = scored.find((s) => s.rel >= 60 && !s.hasAlly);
    if (bride && order(g, { type: 'treaty', partner: bride.other, kind: 'marriage' }, id).ok) return;
  }
  if ((diff === 'hard' || diff === 'expert') && n.gold >= 220 && (g.turn + id) % 8 === 0) {
    const embattledAlly = scored.find(
      (s) => s.hasAlly && (g.wars ?? []).some((w) => w.a === s.other || w.b === s.other) && g.nations[s.other].gold < 90,
    );
    if (embattledAlly && !(g.subsidies ?? []).some((s) => s.from === id && s.to === embattledAlly.other)) {
      if (order(g, { type: 'subsidy', partner: embattledAlly.other, amount: 20, seasons: 3 }, id).ok) return;
    }
  }

  // 3. Renew or switch trade partners according to conduct style ('守诺' vs '务实')
  const tradeLimit = profile === '商贸' ? 2 : 1;
  const activeTrades = g.treaties.filter((t) => t.kind === 'trade' && (t.a === id || t.b === id));
  const expiring = activeTrades.find((t) => t.remaining <= 4);
  if (activeTrades.length < tradeLimit || expiring) {
    const pick = scored.find((s) => (!s.hasTrade || (s.oldTrade && s.oldTrade.remaining <= 4)) && s.rel >= 30);
    if (pick && n.gold >= 35) {
      if (order(g, { type: 'treaty', partner: pick.other, kind: 'trade' }, id).ok) return;
    }
  }

  // 4. Hard/Expert AI proactively gifts or secures passage before flanking
  if ((diff === 'hard' || diff === 'expert') && n.gold >= 75 && (g.turn + id) % 3 === 0) {
    const passPartner = scored.find((s) => !s.hasPass && !s.hasAlly && s.rel >= 33);
    if (passPartner && (profile === '商贸' || diff === 'expert')) {
      if (order(g, { type: 'treaty', partner: passPartner.other, kind: 'passage' }, id).ok) return;
    }
    const giftTarget = scored.find((s) => s.rel >= 22 && s.rel < 55 && (s.commonThreat || profile === '商贸'));
    if (giftTarget && n.gold >= 90) {
      const amt = diff === 'expert' ? 35 : 25;
      if (order(g, { type: 'gift', partner: giftTarget.other, resource: 'gold', amount: amt }, id).ok) return;
    }
  }

  // 4.5 Hard/Expert proactive coercion & covert operations (ultimatum, sowDiscord, subvert)
  if ((diff === 'hard' || diff === 'expert') && g.turn >= 8 && !(g.operations ?? []).some((o) => o.actor === id)) {
    const myTroops = obs.nationTroops[id];
    if ((profile === '扩张' || diff === 'expert') && n.gold >= 40 && (g.turn + id) % 5 === 0) {
      const bullyTarget = scored.find(
        (s) =>
          s.rel < 32 &&
          !hasPact(g, id, s.other, ['alliance', 'marriage', 'peace', 'truce', 'vassal']) &&
          myTroops >= Math.max(100, Math.ceil(obs.nationTroops[s.other] * 2.1)) &&
          (n.ultimatumCooldowns?.[s.other] ?? 0) <= g.turn,
      );
      if (bullyTarget) {
        const capTarget = seat(g, bullyTarget.other);
        const borderProvince = land
          .flatMap((rid) => g.world.regions[rid].neighbors)
          .find(
            (nid) =>
              g.world.regions[nid].owner === bullyTarget.other &&
              nid !== capTarget &&
              nid !== g.world.countries[bullyTarget.other].capital,
          );
        if (
          borderProvince !== undefined &&
          order(g, { type: 'ultimatum', partner: bullyTarget.other, demand: 'region', region: borderProvince }, id).ok
        ) {
          return;
        }
      }
    }
    const idleEnvoy = n.talents.find((t) => t.role === 'idle');
    if (idleEnvoy && (g.turn + id) % 4 === 1) {
      if ((diff === 'expert' || style === '务实') && n.gold >= 180) {
        const enemyBorder = land
          .flatMap((rid) => g.world.regions[rid].neighbors)
          .find((nid) => {
            const owner = g.world.regions[nid].owner;
            if (owner === id || owner < 0) return false;
            if (nid === seat(g, owner) || nid === g.world.countries[owner].capital) return false;
            if (hasPact(g, id, owner, ['alliance', 'marriage', 'vassal'])) return false;
            if ((g.provinces[nid].subvertCooldown ?? 0) > g.turn) return false;
            return n.relations[owner] < 38 && g.provinces[nid].morale < 52;
          });
        if (enemyBorder !== undefined && order(g, { type: 'subvert', region: enemyBorder, talent: idleEnvoy.id }, id).ok) {
          return;
        }
      }
      if (n.gold >= 140) {
        const strongFoe = scored.find((s) => s.rel < 35 && obs.nationTroops[s.other] >= myTroops * 0.7);
        const strongAlly = strongFoe
          ? scored.find(
              (s) =>
                s.other !== strongFoe.other &&
                hasPact(g, strongFoe.other, s.other, ['alliance', 'trade']),
            )
          : undefined;
        if (
          strongFoe &&
          strongAlly &&
          order(g, { type: 'sowDiscord', partner: strongFoe.other, third: strongAlly.other, talent: idleEnvoy.id }, id).ok
        ) {
          return;
        }
      }
    }
  }

  // 5. Execute actual trade orders when grain or goods are needed
  if ((g.turn + id) % 4 === 0 && n.gold >= 70) {
    const tradePartner = scored.find((s) => hasPact(g, id, s.other, ['trade', 'alliance']));
    if (tradePartner && !g.trades.some((t) => t.buyer === id && t.seller === tradePartner.other)) {
      if (n.grain < land.length * 24 && g.nations[tradePartner.other].grain > 120) {
        const unit = tradeUnitPrice(g, id, tradePartner.other, 'grain');
        if (n.gold >= unit * 10 + 30) {
          order(g, { type: 'trade', partner: tradePartner.other, resource: 'grain', buy: true, amount: 10, seasons: 3 }, id);
        }
      }
    }
  }
}

export function planFront(g: Game, id: number) {
  ensureLeaders(g);
  const n = g.nations[id],
    capital = seat(g, id),
    profile = personality(g, id);
  if (capital < 0 || (g.world.options.scenario === 'tutorial' && !g.story?.ended)) return;

  const diff = effectiveDifficulty(g, id);
  const obs = publicObservation(g, id);
  const land = g.world.regions.filter((r) => r.owner === id).map((r) => r.id);

  // Peace / truce consideration when exhausted or long stalemate
  const wars = (g.wars ?? []).filter((w) => w.a === id || w.b === id);
  for (const war of wars) {
    const other = war.a === id ? war.b : war.a;
    if (hasPact(g, id, other, ['truce']) && g.turn - war.since < 12) continue;
    const totalTroops = obs.nationTroops[id];
    const exhausted = n.grain < 35 || totalTroops < 50;
    const flankBusy = diff === 'expert' && wars.length >= 2 && g.turn - war.since >= 8;
    if ((g.turn + id) % 6 === 0 && (exhausted || flankBusy || g.turn - war.since >= 24)) {
      const indemnity = Math.min(64, Math.max(0, n.gold - 45));
      if (order(g, { type: 'treaty', partner: other, kind: 'peace', indemnity }, id).ok) return;
      if (order(g, { type: 'treaty', partner: other, kind: 'truce' }, id).ok) return;
    }
  }

  const allyFoes = new Set<number>();
  for (const t of g.treaties) {
    if (t.a !== id && t.b !== id) continue;
    const ally = t.a === id ? t.b : t.a;
    if (t.kind === 'alliance') {
      for (const w of g.wars ?? []) {
        if (w.a === ally) allyFoes.add(w.b);
        else if (w.b === ally) allyFoes.add(w.a);
      }
    } else if (t.kind === 'coalition' && t.against !== undefined) {
      if (atWar(g, ally, t.against)) allyFoes.add(t.against);
    }
  }

  const period = profile === '扩张' ? 7 : profile === '商贸' ? 13 : 18;
  const allyCall = allyFoes.size > 0 && wars.length === 0 && n.grain >= 70 && g.turn >= 6 && (g.turn + id) % 5 === 0;
  // In quick mode, even trade/defensive leaders contest territory faster once stable
  const quickBoost = g.playstyle === 'quick' && g.turn >= 4 && n.grain >= 90 && (g.turn + id) % 6 === 0;
  const canExpand =
    !wars.length &&
    (((g.turn >= 5 && (g.turn + 2 * id) % period === 0) || allyCall || quickBoost) && n.grain >= 35);

  const idleArmies = n.armies.filter((a) => a.target === null && a.troops > 0).sort((a, b) => b.troops - a.troops);
  if (!idleArmies.length) {
    if (!n.armies.length) order(g, { type: 'recruit', region: capital, amount: 55 }, id);
    updateLeaderGoal(g, id, land, obs, undefined);
    return;
  }

  // Always inspect top candidate for intent/goal updates
  const maxCands = diff === 'expert' ? 3 : diff === 'hard' ? 2 : 1;
  const leadCandidates = collectFrontCandidates(g, id, idleArmies[0], canExpand || diff === 'expert', allyFoes, obs, diff, maxCands);
  updateLeaderGoal(g, id, land, obs, leadCandidates[0]);

  if (!wars.length && !canExpand) return;

  const want = desiredArmySize(g, id);
  const dispatches = Math.min(diff === 'easy' ? 1 : 3, idleArmies.length);
  const flankRisk = diff === 'expert' ? evaluateFlankRisk(g, id, obs) : 0;

  for (let k = 0; k < dispatches; k++) {
    const army = idleArmies[k];
    if (n.armies.some((a) => a !== army && a.region === army.region && a.target === null)) {
      order(g, { type: 'merge', army: army.id }, id);
    }
    const cands = collectFrontCandidates(g, id, army, canExpand, allyFoes, obs, diff, maxCands);
    const front = cands.find((c) => {
      if (diff !== 'expert') return true;
      // Expert checks 2-turn grain sustainability & flank exposure before picking aggressive target
      const need2Turns = Math.max(2, Math.ceil(army.troops / 12) * 2);
      if (n.grain < need2Turns + 20 && !atWar(g, id, c.host)) return false;
      if (flankRisk > army.troops * 1.1 && c.distance > 1 && !atWar(g, id, c.host)) return false;
      return true;
    }) ?? (diff === 'expert' ? undefined : cands[0]);

    if (!front) continue;

    // Capital defense check strictly using PUBLIC observation (no reading hidden unmoved player targets!)
    const capitalUnderVisibleThreat =
      army.region === capital &&
      ((obs.visibleApproaches.get(capital)?.length ?? 0) > 0 ||
        g.world.regions[capital].neighbors.some(
          (nb) => atWar(g, id, g.world.regions[nb].owner) && obs.provinceTroops[nb] >= army.troops * 0.6,
        ));
    if (capitalUnderVisibleThreat) {
      const capMax = Math.min(450, Math.max(220, want));
      if (army.troops < capMax) {
        order(g, { type: 'recruit', region: capital, amount: Math.min(40, capMax - army.troops) }, id);
      }
      continue;
    }

    const mult = diff === 'easy' ? 1.25 : profile === '扩张' ? 0.9 : 1.1;
    const required = front.resistance * mult;

    if (army.troops < required) {
      if ((diff === 'hard' || diff === 'expert') && front.distance === 1 && atWar(g, id, front.host) &&
          (g.provinces[front.target].buildings.fort ?? 0) >= 2 && (g.provinces[front.target].siegeDamage ?? 0) < 2 &&
          army.troops >= Math.max(20, Math.ceil(obs.provinceTroops[front.target] / 2)) && n.grain >= 20) {
        if (order(g, { type: 'siege', army: army.id, target: front.target }, id).ok) continue;
      }
      if (army.region !== front.home) {
        // Easy AI does not consolidate rear armies across provinces
        if (diff !== 'easy') {
          order(g, { type: 'move', army: army.id, target: front.home }, id);
        }
      } else {
        const total = obs.nationTroops[id];
        const cap = Math.max(260, Math.min(450, want));
        if (n.gold >= Math.max(65, budgetCost(g, id) * 2) && n.goods >= 16 && total < want && army.troops < cap) {
          order(
            g,
            {
              type: 'recruit',
              region: front.home,
              amount: Math.min(cap - army.troops, 65, Math.max(25, Math.ceil(required - army.troops))),
            },
            id,
          );
        }
      }
      continue;
    }

    if (hasPact(g, id, front.host, ['trade', 'passage'])) {
      if (!order(g, { type: 'declare', partner: front.host }, id).ok) continue;
    }

    // Hard & Expert keep a border garrison via partial dispatch if adjacent hostile neighbors exist
    if ((diff === 'hard' || diff === 'expert') && army.troops >= required + 45) {
      const exposedBorder = g.world.regions[army.region].neighbors.some((v) => {
        const o = g.world.regions[v].owner;
        return o !== id && o !== front.host && atWar(g, id, o) && obs.provinceTroops[v] > 30;
      });
      if (exposedBorder) {
        const send = Math.max(Math.ceil(required), army.troops - 35);
        if (send < army.troops && supplyRoute(g, id, seat(g, id), army.region).length > 0) {
          if (order(g, { type: 'dispatch', army: army.id, target: front.target, amount: send, confirmHostile: true }, id).ok) {
            continue;
          }
        }
      }
    }

    order(g, { type: 'move', army: army.id, target: front.target }, id);
  }
}
