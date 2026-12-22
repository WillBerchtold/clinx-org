/**
 * What a search in a list compares: the words typed and an item's text, both in small letters and without
 * spaces or dashes, so "100mg" finds "100 MG" and a drug code is found with or without its dashes.
 */
export const plain = (text: string): string => text.toLowerCase().replace(/[\s\-\u2010-\u2015]/g, '');

/** The words of a search. An item matches when its plain text holds every one of them. */
export const searchWords = (typed: string): string[] => typed.split(/\s+/).map(plain).filter(Boolean);
