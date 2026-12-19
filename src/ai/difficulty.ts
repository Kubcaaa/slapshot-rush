import type { Difficulty } from '../core/types';

export interface AIParams {
  speedMult: number;
  decisionInterval: number; // s entre deux décisions (temps de réaction)
  shootRange: number; // distance max de tir
  aimError: number; // radians
  chargeMin: number; chargeMax: number; // temps de charge du tir
  checkChance: number; // tentatives de mise en échec par seconde quand c'est possible
  stealSkill: number;
  passiness: number; // tendance à passer sous pression
  sprintUse: number;
  goalie: { maxSpeed: number; reaction: number; catchSkill: number; posError: number; anticipation: number };
}

export const AI_LEVELS: Record<Difficulty, AIParams> = {
  easy: {
    speedMult: 0.84, decisionInterval: 0.38, shootRange: 10, aimError: 0.2, chargeMin: 0.15, chargeMax: 0.4,
    checkChance: 0.35, stealSkill: 0.5, passiness: 0.25, sprintUse: 0.2,
    goalie: { maxSpeed: 3.0, reaction: 0.22, catchSkill: 0.25, posError: 0.5, anticipation: 0.25 },
  },
  normal: {
    speedMult: 0.95, decisionInterval: 0.22, shootRange: 12, aimError: 0.11, chargeMin: 0.25, chargeMax: 0.6,
    checkChance: 0.8, stealSkill: 0.9, passiness: 0.5, sprintUse: 0.5,
    goalie: { maxSpeed: 3.6, reaction: 0.15, catchSkill: 0.38, posError: 0.3, anticipation: 0.5 },
  },
  hard: {
    speedMult: 1.04, decisionInterval: 0.11, shootRange: 13, aimError: 0.05, chargeMin: 0.4, chargeMax: 0.85,
    checkChance: 1.4, stealSkill: 1.3, passiness: 0.7, sprintUse: 0.85,
    goalie: { maxSpeed: 4.4, reaction: 0.1, catchSkill: 0.48, posError: 0.18, anticipation: 0.75 },
  },
};
