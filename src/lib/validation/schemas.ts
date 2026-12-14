import * as Yup from "yup";
import {
  parseDateTimeLocal,
  validateTicketSaleDates,
} from "@/lib/date-time";

const email = Yup.string().trim().required("Email is required").email("Enter a valid email address");

const password = Yup.string()
  .required("Password is required")
  .min(8, "Password must be at least 8 characters");

export const loginSchema = Yup.object({
  email,
  password: Yup.string().required("Password is required").min(1, "Password is required"),
});

export const registerSchema = Yup.object({
  email,
  password,
  confirmPassword: Yup.string()
    .required("Confirm your password")
    .oneOf([Yup.ref("password")], "Passwords must match"),
});

export const forgotPasswordSchema = Yup.object({
  email,
});

export const resetPasswordSchema = Yup.object({
  password,
  confirmPassword: Yup.string()
    .required("Confirm your password")
    .oneOf([Yup.ref("password")], "Passwords must match"),
});

export const loginOtpSchema = Yup.object({
  email,
  otp: Yup.string()
    .required("OTP is required")
    .matches(/^\d{6}$/, "OTP must be 6 digits"),
});

export const emailOtpOnlySchema = Yup.object({
  otp: Yup.string()
    .required("OTP is required")
    .matches(/^\d{6}$/, "OTP must be 6 digits"),
});

export const verifyOtpSchema = Yup.object({
  otp: Yup.string()
    .required("OTP is required")
    .matches(/^\d{6}$/, "OTP must be 6 digits"),
});

export const eventCreateSchema = Yup.object({
  title: Yup.string().trim().required("Title is required").min(3, "Title must be at least 3 characters"),
  venue: Yup.string().trim().required("Venue is required"),
  city: Yup.string().trim().required("City is required"),
  category: Yup.string().trim().max(80),
  capacity: Yup.number()
    .typeError("Capacity must be a number")
    .required("Capacity is required")
    .min(1, "Capacity must be at least 1"),
  description: Yup.string().trim().required("Description is required").min(10, "Description must be at least 10 characters"),
  startAt: Yup.string()
    .required("Start date is required")
    .test("valid-datetime", "Choose a valid start date and time", (value) =>
      !value || parseDateTimeLocal(value) !== null,
    ),
  endAt: Yup.string()
    .required("End date is required")
    .test("after-start", "End must be after the start", function (value) {
      if (!value || !this.parent.startAt) return true;
      const end = parseDateTimeLocal(value);
      const start = parseDateTimeLocal(this.parent.startAt);
      return Boolean(end && start && end.getTime() > start.getTime());
    }),
  ticketName: Yup.string().trim().required("Ticket name is required").min(2, "Ticket name is required"),
  price: Yup.number().typeError("Price must be a number").required("Price is required").min(0, "Price cannot be negative"),
  ticketQuantity: Yup.number()
    .typeError("Quantity must be a number")
    .required("Quantity is required")
    .integer("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .test("within-capacity", "Quantity cannot exceed capacity", function (value) {
      if (value == null || this.parent.capacity == null) return true;
      return value <= Number(this.parent.capacity);
    }),
  saleStart: Yup.string()
    .required("Sale start is required")
    .test("sale-start-not-past", "Ticket sales cannot start in the past", function (value) {
      if (!value) return true;
      const date = parseDateTimeLocal(value);
      return Boolean(date && date.getTime() >= Date.now());
    }),
  saleEnd: Yup.string()
    .required("Sale end is required")
    .test("valid-datetime", "Choose a valid sale end date and time", (value) =>
      !value || parseDateTimeLocal(value) !== null,
    )
    .test("sale-window", "Sale end must be after the sale start and before the event starts", function (value) {
      if (!value || !this.parent.saleStart || !this.parent.startAt) return true;
      const errors = validateTicketSaleDates(
        this.parent.saleStart,
        value,
        this.parent.startAt,
      );
      return !errors.saleEndDate;
    }),
  imageUrl: Yup.string()
    .trim()
    .test("url", "Image address must be a URL", (value) => !value || /^https?:\/\//.test(value)),
  organizationId: Yup.string().trim().optional(),
});

export const eventUpdateSchema = Yup.object({
  title: Yup.string().trim().required("Title is required").min(3, "Title must be at least 3 characters"),
  venue: Yup.string().trim().required("Venue is required"),
  city: Yup.string().trim().required("City is required"),
  category: Yup.string().trim().max(80),
  capacity: Yup.number()
    .typeError("Capacity must be a number")
    .required("Capacity is required")
    .integer("Capacity must be a whole number")
    .min(1, "Capacity must be at least 1"),
  description: Yup.string().trim(),
  startAt: Yup.string()
    .required("Start date is required")
    .test("valid-datetime", "Choose a valid start date and time", (value) =>
      !value || parseDateTimeLocal(value) !== null,
    ),
  endAt: Yup.string()
    .required("End date is required")
    .test("valid-datetime", "Choose a valid end date and time", (value) =>
      !value || parseDateTimeLocal(value) !== null,
    )
    .test("after-start", "End must be after the start", function (value) {
      if (!value || !this.parent.startAt) return true;
      const end = parseDateTimeLocal(value);
      const start = parseDateTimeLocal(this.parent.startAt);
      return Boolean(end && start && end.getTime() > start.getTime());
    }),
  imageUrl: Yup.string()
    .trim()
    .test("url", "Image address must be a URL", (value) => !value || /^https?:\/\//.test(value)),
});

export const paymentSchema = Yup.object({
  method: Yup.string()
    .oneOf(["upi", "card", "netbanking", "wallet"], "Choose a payment method")
    .required("Choose a payment method"),
  upiId: Yup.string().when("method", {
    is: "upi",
    then: (schema) =>
      schema
        .required("UPI ID is required")
        .matches(/^[\w.-]+@[\w.-]+$/, "Enter a valid UPI ID"),
    otherwise: (schema) => schema.strip(),
  }),
  cardNumber: Yup.string().when("method", {
    is: "card",
    then: (schema) =>
      schema
        .required("Card number is required")
        .matches(/^\d{16}$/, "Card number must be 16 digits"),
    otherwise: (schema) => schema.strip(),
  }),
  cardName: Yup.string().when("method", {
    is: "card",
    then: (schema) => schema.trim().required("Name on card is required"),
    otherwise: (schema) => schema.strip(),
  }),
  cardExpiry: Yup.string().when("method", {
    is: "card",
    then: (schema) =>
      schema
        .required("Expiry is required")
        .matches(/^(0[1-9]|1[0-2])\/\d{2}$/, "Use MM/YY"),
    otherwise: (schema) => schema.strip(),
  }),
  cardCvv: Yup.string().when("method", {
    is: "card",
    then: (schema) =>
      schema.required("CVV is required").matches(/^\d{3,4}$/, "CVV must be 3 or 4 digits"),
    otherwise: (schema) => schema.strip(),
  }),
  bank: Yup.string().when("method", {
    is: "netbanking",
    then: (schema) => schema.required("Select a bank"),
    otherwise: (schema) => schema.strip(),
  }),
  wallet: Yup.string().when("method", {
    is: "wallet",
    then: (schema) => schema.required("Select a wallet"),
    otherwise: (schema) => schema.strip(),
  }),
});

export const deleteAccountSchema = Yup.object({
  email: email,
  confirm: Yup.string()
    .required("Type DELETE to confirm")
    .oneOf(["DELETE"], "Type DELETE to confirm"),
});

export const updateProfileSchema = Yup.object({
  name: Yup.string().trim().min(2, "Name must be at least 2 characters").max(100).required("Name is required"),
  phone: Yup.string().trim().max(30, "Phone is too long"),
});

export const changePasswordSchema = Yup.object({
  currentPassword: Yup.string().required("Current password is required"),
  newPassword: password,
  confirmPassword: Yup.string()
    .required("Confirm your new password")
    .oneOf([Yup.ref("newPassword")], "Passwords must match"),
});

export const supportTicketSchema = Yup.object({
  subject: Yup.string().trim().required("Subject is required").min(3, "Subject must be at least 3 characters").max(200),
  description: Yup.string()
    .trim()
    .required("Description is required")
    .min(10, "Please provide at least 10 characters")
    .max(5000),
  bookingId: Yup.string().trim(),
});

export const refundRequestSchema = Yup.object({
  reason: Yup.string()
    .trim()
    .required("Reason is required")
    .min(10, "Please provide at least 10 characters")
    .max(2000),
});

export const eventReviewSchema = Yup.object({
  rating: Yup.number()
    .typeError("Rating is required")
    .required("Rating is required")
    .integer()
    .min(1)
    .max(5),
  title: Yup.string().trim().max(120),
  body: Yup.string().trim().max(2000),
});
