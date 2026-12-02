import { getModel } from "@/config/models";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT, ADAPTIVE_STAGES, type AdaptiveStage } from "@/config/orbit";
import { reservationMicros } from "@/lib/chat/context";

export type AdaptiveTurnIdentity = Readonly<{ userId: string; conversationId: string; userMessageId?: string; turnId: string }>;
export type AdmissionPermit = Readonly<{
  signal: AbortSignal;
  dispatch: () => void;
  check: () => void;
  observeCost: (actualMicros: number) => void;
  finish: (actualMicros?: number) => void;
}>;
export class AdmissionError extends Error {
  constructor(public code: string) { super(code); }
}
const fail = (code: string): never => { throw new AdmissionError(code); };

/** One leased turn in one process. Never a persistent/replayable execution token.
 * All mutations precede awaits. Admitted attempts/estimates are deliberately never refunded.
 */
export class AdaptiveTurnAdmission {
  readonly identity: AdaptiveTurnIdentity;
  readonly deadline: number;
  readonly finalizationMicros: number;
  #finalModels: readonly string[];
  #calls = 0; #dispatched = 0; #active = 0; #estimate = 0; #overrun = 0;
  #verifications = 0; #escalations = 0; #final = false; #unpriced = false;

  constructor(identity: AdaptiveTurnIdentity, finalModelIds: readonly string[], startedAt = Date.now()) {
    if (!identity.userId || !identity.conversationId || !identity.turnId || !Number.isSafeInteger(startedAt) || startedAt > Date.now() || !finalModelIds.length) fail("orbit_invalid_admission");
    this.identity = Object.freeze({ ...identity });
    this.deadline = startedAt + ADAPTIVE_ORBIT.deadlineMs;
    const models = finalModelIds.map(id => {
      const model = getModel(id);
      if (!model?.enabled || !ADAPTIVE_MODEL_POLICY.some(p => p.modelId === id)) return fail("orbit_no_capable_model");
      return model;
    });
    this.#finalModels = Object.freeze([...new Set(finalModelIds)]);
    this.finalizationMicros = Math.max(...models.map(model => {
      const output = Math.min(ADAPTIVE_ORBIT.finalOutputTokens, model.maxOutputTokens);
      const input = Math.min(ADAPTIVE_ORBIT.inputTokens, model.contextTokens - output);
      if (input <= 0 || output <= 0) return fail("orbit_no_capable_model");
      return reservationMicros(model, input, output);
    }));
    if (!Number.isSafeInteger(this.finalizationMicros) || this.finalizationMicros <= 0 || this.finalizationMicros > ADAPTIVE_ORBIT.reservationBudgetMicros) fail("orbit_turn_budget");
    // Public identity/deadline/headroom cannot be changed to extend a turn or transfer a permit.
    Object.freeze(this);
  }

  snapshot() {
    return Object.freeze({ admittedCalls: this.#calls, dispatchedCalls: this.#dispatched, activeCalls: this.#active,
      committedEstimateMicros: this.#estimate, actualOverrunMicros: this.#overrun,
      verifications: this.#verifications, escalations: this.#escalations, finalAdmitted: this.#final });
  }

  admit(stage: AdaptiveStage, modelId: string, estimateMicros: number, signal: AbortSignal): AdmissionPermit {
    if (!Object.hasOwn(ADAPTIVE_STAGES, stage) || !Number.isSafeInteger(estimateMicros) || estimateMicros <= 0) return fail("orbit_invalid_admission");
    if (signal.aborted) return fail(signal.reason?.name === "TimeoutError" ? "orbit_turn_timeout" : "orbit_cancelled");
    const final = ADAPTIVE_STAGES[stage].final;
    const cutoff = this.deadline - (final ? 0 : ADAPTIVE_ORBIT.finalizationHeadroomMs);
    if (Date.now() >= cutoff) return fail("orbit_turn_timeout");
    if (this.#final || (final && this.#active !== 0)) return fail("orbit_finalization_unavailable");
    if (this.#active >= ADAPTIVE_ORBIT.concurrency) return fail("orbit_concurrency_limit");
    if (this.#calls >= ADAPTIVE_ORBIT.maxCalls - (final ? 0 : 1)) return fail("orbit_call_limit");
    if ((stage === "verification" && this.#verifications >= ADAPTIVE_ORBIT.maxVerifications) ||
      (stage === "escalation" && this.#escalations >= ADAPTIVE_ORBIT.maxEscalations)) return fail("orbit_stage_limit");
    if (final && !this.#finalModels.includes(modelId)) return fail("orbit_finalization_unavailable");
    if (this.#unpriced || this.#estimate + this.#overrun + estimateMicros + (final ? 0 : this.finalizationMicros) > ADAPTIVE_ORBIT.reservationBudgetMicros) return fail("orbit_turn_budget");
    this.#calls++; this.#active++; this.#estimate += estimateMicros;
    if (stage === "verification") this.#verifications++;
    if (stage === "escalation") this.#escalations++;
    if (final) this.#final = true;
    let finished = false, dispatched = false, observedOverrun = 0;
    const observeCost = (actualMicros: number) => {
      if (!Number.isSafeInteger(actualMicros) || actualMicros < 0) this.#unpriced = true;
      else {
        const next = Math.max(observedOverrun, actualMicros - estimateMicros, 0);
        this.#overrun += next - observedOverrun; observedOverrun = next;
      }
    };
    const admittedSignal = AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, Math.min(cutoff - Date.now(), ADAPTIVE_STAGES[stage].timeoutMs)))]);
    const check = () => {
      if (finished) return fail("orbit_permit_used");
      if (admittedSignal.aborted) return fail(admittedSignal.reason?.name === "TimeoutError" ? "orbit_turn_timeout" : "orbit_cancelled");
      if (Date.now() >= cutoff) return fail("orbit_turn_timeout");
    };
    return Object.freeze({ signal: admittedSignal,
      check,
      dispatch: () => {
        if (dispatched) return fail("orbit_permit_used");
        check();
        if (this.#unpriced || this.#estimate + this.#overrun + (this.#final ? 0 : this.finalizationMicros) > ADAPTIVE_ORBIT.reservationBudgetMicros) return fail("orbit_turn_budget");
        dispatched = true; this.#dispatched++;
      },
      observeCost: (actualMicros: number) => { if (finished) return fail("orbit_permit_used"); observeCost(actualMicros); },
      finish: (actualMicros?: number) => {
        if (finished) return;
        if (actualMicros !== undefined) observeCost(actualMicros);
        finished = true; this.#active--;
      },
    });
  }
}
