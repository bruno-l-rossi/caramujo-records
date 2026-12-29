import { avulso } from '../_lib/avulso.js';
import { soCabeca } from '../_lib/cabeca.js';
export const onRequestGet = (ctx) => avulso('f', ctx);

export const onRequestHead = soCabeca(onRequestGet);
