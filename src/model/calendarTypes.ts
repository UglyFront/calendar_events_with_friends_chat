// Типы календарного модуля из оригинального проекта (перенесены без изменений логики).
export interface IDay {
  date: string;
  notThisMount?: boolean;
}

export interface IChangeMonth {
  plus?: boolean;
  value?: string;
}

export type Calendar = IDay;
