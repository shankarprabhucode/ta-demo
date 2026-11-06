import { getContext } from '@microsoft/power-apps/app';
import type { IOperationResult } from '@microsoft/power-apps/data';
import { Ta_candidatesta_queue } from '../generated/models/Ta_candidatesModel';
import { Ta_criterionsta_criteriontype } from '../generated/models/Ta_criterionsModel';
import { Ta_evidenceitemsta_verdict } from '../generated/models/Ta_evidenceitemsModel';
import { Ta_requisitionsta_status } from '../generated/models/Ta_requisitionsModel';
import { Ta_candidatesService } from '../generated/services/Ta_candidatesService';
import { Ta_criterionsService } from '../generated/services/Ta_criterionsService';
import { Ta_evidenceitemsService } from '../generated/services/Ta_evidenceitemsService';
import { Ta_evidenceversionsService } from '../generated/services/Ta_evidenceversionsService';
import { Ta_requisitionsService } from '../generated/services/Ta_requisitionsService';
import { Ta_TransitionService } from '../generated/services/Ta_TransitionService';
import { WhoAmIService } from '../generated/services/WhoAmIService';
import type { BoardData, Queue, TaOsData, Verdict } from './types';

/** Dataverse through the generated services. Reads only; every move goes through ta_Transition. */
export function createDataverseData(): TaOsData {
  return {
    async currentUserId() {
      const ctx = await getContext();
      if (ctx.user.systemUserId) return ctx.user.systemUserId;
      const who = unwrap(await WhoAmIService.WhoAmI(), 'WhoAmI');
      return typeof who.UserId === 'string' ? who.UserId : null;
    },

    async listRequisitions() {
      const rows = unwrap(
        await Ta_requisitionsService.getAll({
          select: ['ta_requisitionid', 'ta_requisitioncode', 'ta_name', 'ta_status'],
          filter: 'statecode eq 0',
          orderBy: ['ta_requisitioncode desc'],
        }),
        'requisitions',
      );
      return rows.map((r) => ({
        id: r.ta_requisitionid,
        code: r.ta_requisitioncode ?? '',
        name: r.ta_name ?? '',
        status: r.ta_status !== undefined ? Ta_requisitionsta_status[r.ta_status] : null,
      }));
    },

    async loadBoard(requisitionId): Promise<BoardData> {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const [candidates, versions, items, criteria] = await Promise.all([
        Ta_candidatesService.getAll({
          select: ['ta_candidateid', 'ta_candidatecode', 'ta_queue', '_ta_currentevidenceversion_value', 'versionnumber'],
          filter,
        }),
        Ta_evidenceversionsService.getAll({ select: ['ta_evidenceversionid', 'ta_name', 'ta_triagereason'], filter }),
        Ta_evidenceitemsService.getAll({
          select: ['ta_evidenceitemid', '_ta_evidenceversion_value', '_ta_criterion_value', 'ta_verdict', 'ta_quote', 'ta_quoteverified', 'ta_rationale'],
          filter,
        }),
        Ta_criterionsService.getAll({ select: ['ta_criterionid', 'ta_name', 'ta_criteriontype', 'ta_ordinal'], filter }),
      ]);

      return {
        candidates: unwrap(candidates, 'candidates').map((c) => ({
          id: c.ta_candidateid,
          code: c.ta_candidatecode ?? c.ta_name ?? c.ta_candidateid,
          queue: c.ta_queue !== undefined ? (Ta_candidatesta_queue[c.ta_queue] as Queue) : null,
          currentEvidenceVersionId: c._ta_currentevidenceversion_value ?? null,
          rowVersion: c.versionnumber !== undefined ? String(c.versionnumber) : null,
        })),
        evidenceVersions: unwrap(versions, 'evidence versions').map((v) => ({
          id: v.ta_evidenceversionid,
          name: v.ta_name ?? '',
          triageReason: v.ta_triagereason ?? null,
        })),
        items: unwrap(items, 'evidence items').map((i) => ({
          id: i.ta_evidenceitemid,
          evidenceVersionId: i._ta_evidenceversion_value ?? '',
          criterionId: i._ta_criterion_value ?? null,
          verdict: i.ta_verdict !== undefined ? (Ta_evidenceitemsta_verdict[i.ta_verdict] as Verdict) : null,
          quote: i.ta_quote ?? null,
          quoteVerified: i.ta_quoteverified === true,
          rationale: i.ta_rationale ?? null,
        })),
        criteria: unwrap(criteria, 'criteria').map((k) => ({
          id: k.ta_criterionid,
          text: k.ta_name ?? '',
          mustHave: k.ta_criteriontype !== undefined && Ta_criterionsta_criteriontype[k.ta_criteriontype] === 'Must have',
          ordinal: k.ta_ordinal ?? Number.MAX_SAFE_INTEGER,
        })),
      };
    },

    async readQueue(candidateId) {
      const c = unwrap(await Ta_candidatesService.get(candidateId, { select: ['ta_queue', 'versionnumber'] }), 'candidate');
      return {
        queue: c.ta_queue !== undefined ? (Ta_candidatesta_queue[c.ta_queue] as Queue) : null,
        rowVersion: c.versionnumber !== undefined ? String(c.versionnumber) : null,
      };
    },

    async transition(req) {
      const out = unwrap(
        await Ta_TransitionService.ta_Transition(
          'Candidate',
          req.candidateId,
          req.action,
          undefined,
          req.actorId ?? undefined,
          'App',
          req.comment ?? undefined,
          req.correlationId,
        ),
        'ta_Transition',
      );
      return { from: String(out.From ?? ''), to: String(out.To ?? '') };
    },
  };
}

function unwrap<T>(result: IOperationResult<T>, what: string): T {
  if (!result.success) {
    throw new Error(`Could not load ${what}: ${result.error?.message ?? 'unknown error'}`);
  }
  return result.data;
}

/** Ids come from Dataverse or the app URL; refuse anything that is not a GUID before it reaches a filter. */
function guid(id: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error(`Not a valid id: ${id}`);
  }
  return id;
}
