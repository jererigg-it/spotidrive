export function curDate(MonthDisplace: number) {
  const today = new Date();
  today.setMonth(today.getMonth() + MonthDisplace);
  return today;
}
