import { createHmac } from "node:crypto";
import {
  AuthFlowType,
  ForgotPasswordCommand,
  ConfirmForgotPasswordCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  GetTokensFromRefreshTokenCommand,
  RevokeTokenCommand,
  type AuthenticationResultType,
} from "@aws-sdk/client-cognito-identity-provider";
import { config } from "../../config/env.ts";
import { cognitoClient } from "../../integrations/cognito/cognito.client.ts";
import { AuthOperationError } from "./auth-operation.error.ts";
import {
  InvalidCredentialsError,
  PasswordPolicyError,
  UnauthenticatedError,
  UserNotConfirmedError,
} from "./auth.error.ts";

const userHash = (username: string) =>
  createHmac("sha256", config.cognito.clientSecret)
    .update(username + config.cognito.client)
    .digest("base64");

export function mapAuthError(error: unknown, sessionOperation = false): never {
  if (error instanceof Error) {
    if (
      [
        "TooManyRequestsException",
        "TooManyFailedAttemptsException",
        "LimitExceededException",
      ].includes(error.name)
    )
      throw new AuthOperationError(
        429,
        "AUTH_RATE_LIMITED",
        "Too many attempts. Try again later."
      );
    if (
      ["NotAuthorizedException", "UserNotFoundException"].includes(error.name)
    )
      throw sessionOperation
        ? new UnauthenticatedError()
        : new InvalidCredentialsError();
    if (
      error.name === "InvalidPasswordException" ||
      error.name === "PasswordHistoryPolicyViolationException"
    )
      throw new PasswordPolicyError();
    if (error.name === "UserNotConfirmedException")
      throw new UserNotConfirmedError();
    if (error.name === "PasswordResetRequiredException")
      throw new AuthOperationError(
        403,
        "PASSWORD_RESET_REQUIRED",
        "Reset your password to continue."
      );
    if (error.name === "InvalidParameterException")
      throw new AuthOperationError(
        400,
        "INVALID_AUTH_REQUEST",
        "The authentication request could not be completed."
      );
  }
  throw error;
}

function tokens(result?: AuthenticationResultType) {
  if (!result?.AccessToken)
    throw new AuthOperationError(
      502,
      "AUTH_PROVIDER_ERROR",
      "Authentication service returned an incomplete response."
    );
  return {
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken,
    expiresIn: result.ExpiresIn,
    tokenType: result.TokenType,
  };
}

export async function loginUser(email: string, password: string) {
  try {
    const result = await cognitoClient.send(
      new InitiateAuthCommand({
        AuthFlow: AuthFlowType.USER_PASSWORD_AUTH,
        ClientId: config.cognito.client,
        AuthParameters: {
          USERNAME: email,
          PASSWORD: password,
          SECRET_HASH: userHash(email),
        },
      })
    );
    if (result.ChallengeName === "NEW_PASSWORD_REQUIRED" && result.Session) {
      const required: string[] = JSON.parse(
        result.ChallengeParameters?.requiredAttributes ?? "[]"
      );
      if (required.length)
        throw new AuthOperationError(
          403,
          "PROFILE_INCOMPLETE",
          "Ask the administrator to complete the required account attributes."
        );
      return {
        nextStep: "NEW_PASSWORD_REQUIRED" as const,
        session: result.Session,
        username:
          result.ChallengeParameters?.USER_ID_FOR_SRP ??
          result.ChallengeParameters?.USERNAME ??
          email,
      };
    }
    if (result.ChallengeName)
      throw new AuthOperationError(
        501,
        "AUTH_CHALLENGE_UNSUPPORTED",
        "Additional authentication is not supported yet."
      );
    return {
      nextStep: "AUTHENTICATED" as const,
      ...tokens(result.AuthenticationResult),
    };
  } catch (error) {
    mapAuthError(error);
  }
}

export async function newPassword(
  username: string,
  password: string,
  session: string
) {
  try {
    const result = await cognitoClient.send(
      new RespondToAuthChallengeCommand({
        ClientId: config.cognito.client,
        ChallengeName: "NEW_PASSWORD_REQUIRED",
        Session: session,
        ChallengeResponses: {
          USERNAME: username,
          NEW_PASSWORD: password,
          SECRET_HASH: userHash(username),
        },
      })
    );
    if (result.ChallengeName)
      throw new AuthOperationError(
        501,
        "AUTH_CHALLENGE_UNSUPPORTED",
        "Additional authentication is not supported yet."
      );
    return tokens(result.AuthenticationResult);
  } catch (error) {
    mapAuthError(error, true);
  }
}

export async function refresh(token: string) {
  try {
    const result = await cognitoClient.send(
      new GetTokensFromRefreshTokenCommand({
        ClientId: config.cognito.client,
        ClientSecret: config.cognito.clientSecret,
        RefreshToken: token,
      })
    );
    return tokens(result.AuthenticationResult);
  } catch (error) {
    mapAuthError(error, true);
  }
}

export async function logout(token: string) {
  try {
    await cognitoClient.send(
      new RevokeTokenCommand({
        ClientId: config.cognito.client,
        ClientSecret: config.cognito.clientSecret,
        Token: token,
      })
    );
  } catch (error) {
    if (error instanceof Error && error.name === "NotAuthorizedException")
      return;
    mapAuthError(error, true);
  }
}

export async function forgotPassword(email: string) {
  try {
    await cognitoClient.send(
      new ForgotPasswordCommand({
        ClientId: config.cognito.client,
        Username: email,
        SecretHash: userHash(email),
      })
    );
  } catch (error) {
    // Match Cognito's privacy-preserving response for unknown/ineligible accounts.
    if (
      error instanceof Error &&
      [
        "UserNotFoundException",
        "InvalidParameterException",
        "NotAuthorizedException",
      ].includes(error.name)
    )
      return;
    if (error instanceof Error && error.name === "CodeDeliveryFailureException")
      throw new AuthOperationError(
        503,
        "CODE_DELIVERY_FAILED",
        "The recovery service is temporarily unavailable."
      );
    mapAuthError(error);
  }
}

export async function resetPassword(
  email: string,
  code: string,
  password: string
) {
  try {
    await cognitoClient.send(
      new ConfirmForgotPasswordCommand({
        ClientId: config.cognito.client,
        Username: email,
        SecretHash: userHash(email),
        ConfirmationCode: code,
        Password: password,
      })
    );
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "CodeMismatchException",
        "UserNotFoundException",
        "NotAuthorizedException",
      ].includes(error.name)
    )
      throw new AuthOperationError(
        400,
        "INVALID_RESET_CODE",
        "The recovery code is invalid."
      );
    if (error instanceof Error && error.name === "ExpiredCodeException")
      throw new AuthOperationError(
        400,
        "RESET_CODE_EXPIRED",
        "The recovery code has expired. Request a new code."
      );
    mapAuthError(error);
  }
}
