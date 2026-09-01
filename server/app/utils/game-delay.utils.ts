export class GameDelayUtils {
    static sleep(ms: number) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    static async delayRandom(min: number, max: number) {
        const duration = Math.floor(Math.random() * (max - min + 1)) + min;
        return this.sleep(duration);
    }
}
