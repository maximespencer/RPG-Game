/* eslint-disable @typescript-eslint/no-explicit-any */
/* Accessing a private attribute for testing purposes. `any` is used intentionally to bypass the visibility restrictions */

import { TestBed } from '@angular/core/testing';
import { TIMEOUT } from '@common/constants/time.consts';
import { CaptureService } from './capture.service';

describe('CaptureService', () => {
  let service: CaptureService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CaptureService);
  });

  it('should remove border and capture element (mocked render)', async () => {
    const element = document.createElement('div');
    element.style.border = '1px solid black';

    const fakeCanvas = document.createElement('canvas');
    fakeCanvas.toDataURL = jasmine.createSpy().and.returnValue('data:image/jpeg;base64,fakeImageData');

    spyOn(service as any, 'renderElement').and.returnValue(Promise.resolve(fakeCanvas));

    const result = await service.captureElement(element);

    expect(element.style.border).toBe('none');
    expect(result).toBe('data:image/jpeg;base64,fakeImageData');
    expect((service as any).renderElement).toHaveBeenCalledWith(element);
  });

  it('should call html2canvas and return a real canvas (integration test)', async () => {
    const element = document.createElement('div');
    element.style.width = '100px';
    element.style.height = '100px';
    element.style.border = '1px solid black';
    document.body.appendChild(element);

    try {
      const result = await (service as any).renderElement(element);
      expect(result).toBeInstanceOf(HTMLCanvasElement);
    } finally {
      document.body.removeChild(element);
    }
  }, TIMEOUT);
});
