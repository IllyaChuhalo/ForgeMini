import { z } from "zod";
import type { Lang } from "./index.js";

export function getLoginSchema(lang: Lang = "uk") {
  const isUk = lang === "uk";
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, isUk ? "Введіть e-mail адресу" : "Enter your e-mail address")
      .email(
        isUk
          ? "Некоректний формат e-mail (напр. hero@dnd.ua)"
          : "Enter a valid e-mail (e.g. hero@dnd.ua)"
      ),
    password: z
      .string()
      .min(1, isUk ? "Введіть пароль" : "Enter your password")
      .min(
        6,
        isUk
          ? "Пароль має містити щонайменше 6 символів"
          : "Password must be at least 6 characters"
      ),
  });
}

export function getRegisterSchema(lang: Lang = "uk") {
  const isUk = lang === "uk";
  return getLoginSchema(lang).extend({
    name: z
      .string()
      .trim()
      .min(1, isUk ? "Вкажіть ваше ім’я" : "Enter your name")
      .min(
        2,
        isUk
          ? "Ім’я має містити мінімум 2 символи"
          : "Name must be at least 2 characters"
      )
      .max(80, isUk ? "Ім’я занадто довге" : "Name is too long"),
  });
}

export function getOrderCustomerSchema(lang: Lang = "uk") {
  const isUk = lang === "uk";
  return z.object({
    customerName: z
      .string()
      .trim()
      .min(1, isUk ? "Вкажіть ім’я отримувача" : "Enter recipient name")
      .min(
        2,
        isUk
          ? "Ім’я має містити мінімум 2 символи"
          : "Name must be at least 2 characters"
      ),
    customerEmail: z
      .string()
      .trim()
      .min(1, isUk ? "Вкажіть e-mail для квитанції" : "Enter e-mail for receipt")
      .email(
        isUk
          ? "Некоректний формат e-mail (напр. hero@dnd.ua)"
          : "Enter a valid e-mail (e.g. hero@dnd.ua)"
      ),
    customerPhone: z
      .string()
      .trim()
      .optional()
      .refine(
        (val) => !val || val.length >= 5,
        isUk ? "Контакт має містити мінімум 5 символів" : "Contact must be at least 5 characters"
      ),
  });
}

export function extractZodFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
