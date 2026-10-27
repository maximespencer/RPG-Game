import { NameColorPipe } from './name-color.pipe';

describe('NameColorPipe', () => {
    const pipe = new NameColorPipe();

    it('turns a name-effect item into the class of its effect', () => {
        expect(pipe.transform('name-color-mint')).toBe('name-fx-fire');
    });

    it('leaves the default color for no item or an unknown one', () => {
        expect(pipe.transform(null)).toBeNull();
        expect(pipe.transform(undefined)).toBeNull();
        expect(pipe.transform('profile-avatar-golden')).toBeNull();
        expect(pipe.transform('name-color-unknown')).toBeNull();
    });
});
