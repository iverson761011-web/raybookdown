import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TARGET,normalizeDashboard} from '../dashboard-model.mjs';
import {SECOND_TARGET} from '../league-targets.mjs';
import {normalizeSecondBundle} from '../league-bundle.mjs';
import {assembleSecondBundle} from './build-second-league.mjs';
const original=JSON.parse(fs.readFileSync(new URL('../tests/fixtures/dashboard.json',import.meta.url),'utf8'));
const dashboard={...structuredClone(original),...SECOND_TARGET};
const now=new Date('2026-11-12T17:00:00.000Z');
const ts=now.toISOString();
const week={SchemaVersion:1,Status:'unavailable',CheckedAtUtc:ts,RetrievedAtUtc:null,SourceUpdatedAtUtc:null,PeriodBasis:'taipei_calendar',YahooWeekBoundsKnown:false,RangeStartDateTaipei:'2026-11-09',RangeEndDateTaipei:'2026-11-15',CoverageVerified:false,UnavailableDates:[],TeamCodeAliases:{},Teams:[]};
const args={rawDashboard:dashboard,week,baseEvidence:{TargetNbaDateET:'2026-11-11',Day:{Status:'waiting'}},history:{Days:[]},now};
test('secondary snapshots verify the named authorized season and do not fallback to the primary feed',()=>{
 assert.throws(()=>normalizeDashboard(dashboard),/不符/);
 assert.throws(()=>assembleSecondBundle({...args,rawDashboard:original}),/不符/);
 assert.throws(()=>assembleSecondBundle({...args,rawDashboard:{...dashboard,Team:TARGET.Team}}),/不符/);
 const b=assembleSecondBundle(args);
 assert.equal(normalizeSecondBundle(b).dashboard.Team,SECOND_TARGET.Team);
 assert.equal(b.Recommendations.Status,'waiting');
 for(const key of ['Budget','Transactions'])assert.equal(b.Dashboard.Sections[key].Data,null);
});
test('extra records and invalid credentials are not allowed in the publicly consumed bundle',()=>{
 const b=assembleSecondBundle(args);
 assert.throws(()=>normalizeSecondBundle({...b,extra:{Owner:'private'}}));
 b.Dashboard.Sections.Roster.Data.Players[0].teamId='unsafe';
 assert.throws(()=>normalizeSecondBundle(b),/識別/);
});
