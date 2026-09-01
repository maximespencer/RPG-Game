export interface Timer {
    intervalId: NodeJS.Timeout;
    remainingTime: number;
    isPaused: boolean;
    onEnd: () => void;
}