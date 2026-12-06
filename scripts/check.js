import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {significance} from '../server/scoring.js';
import {selectMoments} from '../server/narration-fallback.js';

const cases = [
  ['match.json',54,254,'mi',166,7,'rcb',167,8,15],
  ['match-20.json',20,262,'rcb',240,4,'mi',222,5,45]
];
for (const [file,number,length,first,firstScore,firstWickets,second,secondScore,secondWickets,finalNeed] of cases) {
  const {number:matchNumber,events,teams} = JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
  assert.equal(matchNumber,number);
  assert.equal(events.length,length);
  for (const [index,event] of events.entries()) {
    const prev = events[index-1];
    const same = prev?.innings === event.innings;
    const roster = teams.find(team => team.id === event.team);
    const opposition = teams.find(team => team.id !== event.team);
    assert.ok(roster.players.includes(event.batter) && opposition.players.includes(event.bowler));
    assert.equal(event.ballIndex,index);
    assert.equal(event.score,(same ? prev.score : 0)+event.runs+event.extras);
    assert.equal(event.wickets,(same ? prev.wickets : 0)+Number(event.wicket));
    assert.equal(event.legalBalls,(same ? prev.legalBalls : 0)+Number(event.isLegal));
    assert.equal(event.target,event.innings===1 ? null : firstScore+1);
    event.significance = significance(event,prev);
    assert.ok(event.significance >= 0 && event.significance <= 100);
  }
  const firstEnd = events.findLast(event => event.innings===1);
  const secondEnd = events.at(-1);
  assert.deepEqual([firstEnd.team,firstEnd.score,firstEnd.wickets,firstEnd.legalBalls],[first,firstScore,firstWickets,120]);
  assert.deepEqual([secondEnd.team,secondEnd.score,secondEnd.wickets,secondEnd.legalBalls],[second,secondScore,secondWickets,120]);
  assert.equal(firstScore+1-events.findLast(e => e.innings===2 && e.over===18).score,finalNeed);
  const highlights = selectMoments(events,-1,events.length-1,2);
  assert.equal(highlights.length,6);
  assert.ok(highlights.every((event,i) => !i || event.ballIndex > highlights[i-1].ballIndex));
  console.log('Validated IPL Match '+number+' ('+length+' deliveries).');
}
