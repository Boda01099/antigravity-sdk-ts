# Multimodal Ingestion Guide

This guide describes how to pass rich multimedia files (images, audio, video, documents) alongside textual instructions to the agent.

## Multimedia Ingestion

In TypeScript, you can attach files using content classes or by reading them from a file path:

### 1. From a File Path

The `fromFile` utility automatically guesses the MIME type, reads the file safely, and returns the appropriate media class instance:

```typescript
import { Agent, LocalAgentConfig, fromFile } from 'antigravity-sdk-ts';

const config = new LocalAgentConfig();
const agent = new Agent(config);
await agent.start();

try {
  // Load files
  const specPdf = fromFile('spec.pdf', 'The product specification doc');
  const chartImage = fromFile('blueprint.png', 'Architecture diagram');

  // Chat with both prompt and media files
  const response = await agent.chat([
    'Analyze this blueprint diagram against the specification PDF:',
    chartImage,
    specPdf,
  ]);

  console.log(await response.text());
} finally {
  await agent.close();
}
```

### 2. From Memory (Raw Bytes)

Construct media classes directly if you already have the file contents loaded in memory:

```typescript
import { Image } from 'antigravity-sdk-ts';

const rawBytes = new Uint8Array([/* file bytes */]);
const image = new Image(rawBytes, 'image/png', 'Blueprint chart');
```

### Supported Formats

-   **Images**: `image/png`, `image/jpeg`, `image/webp`, `image/bmp`
-   **Documents**: `application/pdf`, `application/json`, `text/plain`, `text/html`, `text/css`, `text/javascript`
-   **Audio**: `audio/wav`, `audio/mp3`, `audio/aac`, etc.
-   **Video**: `video/mp4`, `video/webm`, etc.
