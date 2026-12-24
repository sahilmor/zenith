import type { Column } from './models/column.model.js';

const doneName = /^(done|completed?)$/i;

/** Columns from before this was a setting go by their name, until someone sets it or renames them. */
export const isDoneColumn = ({ done, name }: Pick<Column, 'done' | 'name'>): boolean =>
  done ?? doneName.test(name);

/** The same rule, for a column that was looked up as `column` in the database. */
export const openColumn = {
  'column.archived': false,
  $or: [{ 'column.done': false }, { 'column.done': null, 'column.name': { $not: doneName } }],
};
