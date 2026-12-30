import { useState } from 'react';
import type { ImageProps, PlaitImageBoard } from '@plait/common';
import type { PlaitBoard } from '@plait/core';
import { getVideo } from '@thinkix/plait-utils';
import { renderComponent } from './render-component';

const CENTERED = { gridArea: '1 / 1' };
const PLAY_SHAPE = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="44"><rect fill="#18181b" fill-opacity=".85" width="64" height="44" rx="12"/><path d="M26 13v18l15-9z" fill="#fff"/></svg>';
const PLAY_BUTTON = `url("data:image/svg+xml,${encodeURIComponent(PLAY_SHAPE)}")`;

// An exported picture has inline styles only, so nothing here uses a class.
function VideoPicture({ url, width, height }: { url: string; width: number; height: number }) {
  const [isMissing, setIsMissing] = useState(false);
  return (
    <div data-video style={{ display: 'grid', width, height, placeItems: 'center', overflow: 'hidden', borderRadius: 8, background: '#27272a' }}>
      {!isMissing && (
        <img
          alt=""
          draggable={false}
          onError={() => setIsMissing(true)}
          src={url}
          style={{ ...CENTERED, width, height, maxWidth: 'none', objectFit: 'cover', pointerEvents: 'none' }}
        />
      )}
      <div data-play style={{ ...CENTERED, width: 64, height: 44, cursor: 'pointer', background: PLAY_BUTTON }} title="Play" />
    </div>
  );
}

function Image({ imageItem, element, getRectangle }: ImageProps) {
  const { width, height } = getRectangle();
  if (element && getVideo(element)) return <VideoPicture key={imageItem.url} height={height} url={imageItem.url} width={width} />;
  return (
    <img
      src={imageItem.url}
      alt=""
      className="pointer-events-none absolute left-0 top-0 max-w-none"
      style={{ width, height }}
      draggable={false}
    />
  );
}

export function addImageRenderer(board: PlaitBoard): PlaitBoard {
  const imageBoard = board as PlaitBoard & PlaitImageBoard;
  imageBoard.renderImage = (container, props) => renderComponent(Image, container, props);
  return imageBoard;
}
