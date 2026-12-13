// Colours for the class screen's parts (assignment rows, chart, number pad). They sit on the class colour
// (white ink) in the what-if sheet, and on the paper background (theme ink) on the class page.
import { createContext, useContext } from 'react';

export interface ClassInk {
  fg: string; // main text
  sub: string; // secondary text
  line: string; // dividers and outlines
  soft: string; // selected rows, keys
  mark: string; // slider, chart bars, progress fill
  onMark: string; // text on `mark`
}

export const WHITE_INK: ClassInk = { fg: '#FFFFFF', sub: 'rgba(255,255,255,0.85)', line: 'rgba(255,255,255,0.45)', soft: 'rgba(255,255,255,0.16)', mark: '#FFFFFF', onMark: '#18181B' };

export const ClassInkContext = createContext<ClassInk>(WHITE_INK);
export const useClassInk = () => useContext(ClassInkContext);
