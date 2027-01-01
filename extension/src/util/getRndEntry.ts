export const getRndEntry = <T>(arr: ReadonlyArray<T>): T => {
  const rndIndex = Math.floor(Math.random() * arr.length);
  return arr[rndIndex];
};

export const getRndIndex = <T>(arr: ReadonlyArray<T>): number => {
  return Math.floor(Math.random() * arr.length);
};
