export const VIRTUAL_PLAYER_CONSTS = {
    idRandomMax: 1000,
    randomTieBreakProbability: 0.5,

    baseMovePoints: 4,
    speedBonusPoints: 6,

    ctfTeamModulo: 2,

    adjacentDistance: 1,

    decisionDelayMin: 400,
    decisionDelayMax: 1500,

    afterActionDelayMin: 350,
    afterActionDelayMax: 1200,

    doorOpenDelayMin: 150,
    doorOpenDelayMax: 300,

    moveStepDelayMin: 150,
    moveStepDelayMax: 450,

    fallbackDelayMin: 200,
    fallbackDelayMax: 600,

    closePopUpDelay: 3000,
    handleCombatEndTimeout: 1500
} as const;
