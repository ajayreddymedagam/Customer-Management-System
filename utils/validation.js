const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const isValidEmail = (value) =>
  isNonEmptyString(value) && EMAIL_REGEX.test(value.trim());

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const handleRouteError = (res, error, fallbackMessage, duplicateMessage = "Duplicate value already exists") => {
  if (error?.code === 11000) {
    return res.status(409).json({ message: duplicateMessage });
  }
  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return res.status(400).json({ message: error.message });
  }
  return res.status(500).json({ message: fallbackMessage, error: error.message });
};

module.exports = {
  isNonEmptyString,
  isValidEmail,
  escapeRegex,
  handleRouteError,
};
