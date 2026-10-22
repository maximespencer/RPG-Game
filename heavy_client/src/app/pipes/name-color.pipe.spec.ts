import { NameColorPipe } from './name-color.pipe';

describe('NameColorPipe', () => {
    const pipe = new NameColorPipe();

    it('turns a name-color item into its color', () => {
        expect(pipe.transform('name-color-gold')).toBe('#ffd60a');
    });

    it('leaves the default color for no item or an unknown one', () => {
        expect(pipe.transform(null)).toBeNull();
        expect(pipe.transform(undefined)).toBeNull();
        expect(pipe.transform('profile-avatar-golden')).toBeNull();
        expect(pipe.transform('name-color-unknown')).toBeNull();
    });
});
