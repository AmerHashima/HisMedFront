import { Signal } from '@angular/core';

export interface MasterDataOption {
  value: string;
  en: string;
  ar?: string | null;
}

export interface MasterDataField {
  /** Property name in both the row and the save request. */
  key: string;
  label: string;
  type?: 'text' | 'number' | 'select';
  options?: Signal<MasterDataOption[]>;
  required?: boolean;
  default?: string | number;
  maxLength?: number;
  /** Shown only in the form, not in the table. */
  formOnly?: boolean;
  /** Shown only in the table. */
  listOnly?: boolean;
  /** Cannot change after the record is created. */
  fixed?: boolean;
  /** Text shown for an empty select, when empty has a meaning. */
  emptyLabel?: string;
}

/** A simple list that the API exposes as GET (paged), POST and PUT on one address. */
export interface MasterDataConfig {
  url: string;
  title: string;
  fields: MasterDataField[];
  managePermission: string;
}

export interface MasterDataRow {
  id: string;
  isActive: boolean;
  [key: string]: unknown;
}
