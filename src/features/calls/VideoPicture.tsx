import { createElement } from 'react';
import type { ViewProps } from 'react-native';

import { getVideoView } from './callEngine';

/** One camera's picture, `uid: 0` being this phone's own. Nothing where Agora is absent. */
export function VideoPicture({ uid, onTop, style }: { uid: number; onTop?: boolean; style?: ViewProps['style'] }) {
  const view = getVideoView();
  return view ? createElement(view, { canvas: { uid }, zOrderMediaOverlay: !!onTop, style }) : null;
}
