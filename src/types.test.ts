import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  ThinkingLevel,
  GenerationConfig,
  ModelEntry,
  ModelConfig,
  GeminiConfig,
  CapabilitiesConfig,
  BuiltinTools,
  fromFile,
  Image,
  Document,
  Audio,
  Video,
  BaseMedia,
} from './types.js';

describe('Antigravity Core Types Phase 1 Tests', () => {
  it('should instantiate config objects with correct defaults', () => {
    const config = new GeminiConfig();
    expect(config.apiKey).toBeUndefined();
    expect(config.models.default.name).toBe('gemini-3.5-flash');
    expect(config.models.imageGeneration.name).toBe('gemini-3.1-flash-image-preview');

    const customEntry = new ModelConfig({ default: 'custom-model' });
    expect(customEntry.default).toBeInstanceOf(ModelEntry);
    expect(customEntry.default.name).toBe('custom-model');
  });

  it('should validate tool configurations in CapabilitiesConfig', () => {
    const cap = new CapabilitiesConfig({
      enableSubagents: true,
      enabledTools: [BuiltinTools.VIEW_FILE],
    });
    expect(cap.enableSubagents).toBe(true);
    expect(cap.enabledTools).toContain(BuiltinTools.VIEW_FILE);

    expect(() => {
      new CapabilitiesConfig({
        enabledTools: [BuiltinTools.VIEW_FILE],
        disabledTools: [BuiltinTools.CREATE_FILE],
      });
    }).toThrow('enabledTools and disabledTools should be mutually exclusive.');
  });

  it('should provide correct sets of built-in tools', () => {
    expect(BuiltinTools.readOnly()).toContain(BuiltinTools.VIEW_FILE);
    expect(BuiltinTools.readOnly()).not.toContain(BuiltinTools.RUN_COMMAND);

    expect(BuiltinTools.nondestructive()).toContain(BuiltinTools.EDIT_FILE);
    expect(BuiltinTools.nondestructive()).not.toContain(BuiltinTools.RUN_COMMAND);

    expect(BuiltinTools.fileTools()).toEqual([
      BuiltinTools.VIEW_FILE,
      BuiltinTools.CREATE_FILE,
      BuiltinTools.EDIT_FILE,
    ]);
  });

  it('should load polymorphic multimedia files and resolve correct class', () => {
    const testImage = path.resolve('test_image.png');
    const testDoc = path.resolve('test_doc.txt');
    const testAudio = path.resolve('test_audio.wav');
    const testVideo = path.resolve('test_video.mp4');

    fs.writeFileSync(testImage, Buffer.from([1, 2, 3, 4]));
    fs.writeFileSync(testDoc, 'hello world');
    fs.writeFileSync(testAudio, Buffer.from([5, 6, 7, 8]));
    fs.writeFileSync(testVideo, Buffer.from([9, 10, 11, 12]));

    try {
      const imgObj = fromFile(testImage, 'Test image file');
      expect(imgObj).toBeInstanceOf(Image);
      expect(imgObj.mimeType).toBe('image/png');
      expect(imgObj.description).toBe('Test image file');
      expect(imgObj.data).toEqual(new Uint8Array([1, 2, 3, 4]));

      const docObj = BaseMedia.fromFile(testDoc);
      expect(docObj).toBeInstanceOf(Document);
      expect(docObj.mimeType).toBe('text/plain');
      expect(docObj.data).toEqual(new Uint8Array(Buffer.from('hello world')));

      const audioObj = fromFile(testAudio);
      expect(audioObj).toBeInstanceOf(Audio);
      expect(audioObj.mimeType).toBe('audio/wav');

      const videoObj = fromFile(testVideo);
      expect(videoObj).toBeInstanceOf(Video);
      expect(videoObj.mimeType).toBe('video/mp4');

      expect(() => fromFile('nonexistent_file.unknown')).toThrow();
    } finally {
      if (fs.existsSync(testImage)) fs.unlinkSync(testImage);
      if (fs.existsSync(testDoc)) fs.unlinkSync(testDoc);
      if (fs.existsSync(testAudio)) fs.unlinkSync(testAudio);
      if (fs.existsSync(testVideo)) fs.unlinkSync(testVideo);
    }
  });
});
