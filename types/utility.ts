type MutableValue<Value> = Value extends readonly (infer Item)[] ? Item[] : Value;

export type Mutable<T> = {
  -readonly [Key in keyof T]: MutableValue<T[Key]>;
};
