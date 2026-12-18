import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
Object.assign(process.env, {
  DB_HOST:"127.0.0.1", DB_PORT:"15432", DB_NAME:"test", DB_USERNAME:"test", DB_PASSWORD:"synthetic",
  COGNITO_REGION:"eu-central-1", COGNITO_USER_POOL_ID:"eu-central-1_test",
  COGNITO_CLIENT_ID:"testclient", COGNITO_CLIENT_SECRET:"synthetic-client-secret",
  FRONTEND_ORIGIN:"http://localhost:5173",
});
const { app } = await import("../src/app.ts");
const { cognitoClient } = await import("../src/integrations/cognito/cognito.client.ts");
const { accessTokenVerifier } = await import("../src/integrations/cognito/cognito.verifier.ts");
const { JwtParseError } = await import("aws-jwt-verify/error");
const { prisma } = await import("../src/db/prisma.ts");
const { aggregateStats } = await import("../src/modules/counties/counties.stats.ts");
const { mapCounty } = await import("../src/modules/counties/counties.utils.ts");
const { updateUatSchema } = await import("../src/modules/uats/uats.validation.ts");
const repository = await import("../src/modules/uats/uats.repository.ts");
const { getUatStatsByCounty } = await import("../src/modules/counties/counties.repository.ts");
let server, url, send;
const result = {AuthenticationResult:{AccessToken:"synthetic-access",RefreshToken:"synthetic-refresh",ExpiresIn:900,TokenType:"Bearer"}};
before(async () => {
  accessTokenVerifier.verify = async token => { if(token !== "synthetic-access") throw new JwtParseError("Invalid token"); return {sub:"any-admin"}; };
  cognitoClient.send = async command => send(command);
  server = app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  url = "http://127.0.0.1:" + server.address().port;
});
beforeEach(() => { send = async () => result; });
after(async () => { await new Promise(resolve=>server.close(resolve)); await prisma.$disconnect(); cognitoClient.destroy(); });
const request = (path, body, extra={}) => fetch(url+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://localhost:5173",...extra},body:JSON.stringify(body)});
test("public registration endpoints are removed and protected writes need a token",async()=>{
  for(const path of ["/auth/register","/auth/register/confirm","/auth/register/resend-code"]) assert.equal((await request(path,{})).status,404);
  assert.equal((await request("/auth/forgot-password",{})).status,501);
  assert.equal((await fetch(url+"/uats/1",{method:"PATCH",headers:{"Content-Type":"application/json"},body:'{"name":"Test"}'})).status,401);
  assert.equal((await fetch(url+"/auth/me")).status,401);
});
test("login keeps refresh token in HttpOnly cookie and refresh preserves absolute expiry",async()=>{
  const login = await request("/auth/login",{email:"admin@example.com",password:"synthetic-password"});
  assert.equal(login.status,200);
  const cookie = login.headers.get("set-cookie");
  assert.match(cookie,/HttpOnly/); assert.match(cookie,/SameSite=Lax/); assert.match(cookie,/Path=\/auth/);
  const body = await login.json(); assert.equal(body.accessToken,"synthetic-access"); assert.equal(body.refreshToken,undefined);
  const expiry = cookie.match(/Expires=([^;]+)/)[1];
  send = async command => { assert.equal(command.constructor.name,"GetTokensFromRefreshTokenCommand"); return {AuthenticationResult:{...result.AuthenticationResult,RefreshToken:"rotated-synthetic"}}; };
  const refreshed = await request("/auth/refresh",{}, {Cookie:cookie.split(";")[0]});
  assert.equal(refreshed.status,200);
  assert.equal(refreshed.headers.get("set-cookie").match(/Expires=([^;]+)/)[1],expiry);
  assert.equal((await refreshed.json()).refreshToken,undefined);
});
test("missing and tampered refresh cookies fail; foreign origins fail",async()=>{
  assert.equal((await request("/auth/refresh",{})).status,401);
  assert.equal((await request("/auth/refresh",{}, {Cookie:"admin_refresh=tampered"})).status,401);
  assert.equal((await request("/auth/login",{}, {Origin:"https://other.example"})).status,403);
});
test("temporary passwords complete a Cognito challenge",async()=>{
  send = async () => ({ChallengeName:"NEW_PASSWORD_REQUIRED",Session:"synthetic-session",ChallengeParameters:{USER_ID_FOR_SRP:"canonical-user",requiredAttributes:"[]"}});
  const response = await request("/auth/login",{email:"admin@example.com",password:"temporary"});
  assert.equal((await response.json()).username,"canonical-user");
  send = async command => {assert.equal(command.constructor.name,"RespondToAuthChallengeCommand");assert.equal(command.input.ChallengeResponses.USERNAME,"canonical-user");return result;};
  assert.equal((await request("/auth/new-password",{username:"canonical-user",session:"synthetic-session",password:"synthetic-new-password",confirmPassword:"synthetic-new-password"})).status,200);
});
test("invalid credentials are indistinguishable and expired refresh clears cookie",async()=>{
  for(const name of ["UserNotFoundException","NotAuthorizedException"]) {
    send = async ()=>{throw Object.assign(new Error("synthetic-secret"),{name});};
    const response = await request("/auth/login",{email:"admin@example.com",password:"wrong"});
    assert.equal(response.status,401); assert.equal((await response.json()).error.code,"INVALID_CREDENTIALS");
  }
  send = async () => result;
  const login = await request("/auth/login",{email:"admin@example.com",password:"synthetic"});
  send = async ()=>{throw Object.assign(new Error("synthetic-secret"),{name:"NotAuthorizedException"});};
  const response = await request("/auth/refresh",{}, {Cookie:login.headers.get("set-cookie").split(";")[0]});
  assert.equal(response.status,401); assert.match(response.headers.get("set-cookie"),/1970/);
});
test("logout revokes the refresh token and clears the cookie",async()=>{
  const login = await request("/auth/login",{email:"admin@example.com",password:"synthetic"});
  send = async command => {assert.equal(command.constructor.name,"RevokeTokenCommand"); assert.equal(command.input.Token,"synthetic-refresh"); return {};};
  const response = await request("/auth/logout",{}, {Cookie:login.headers.get("set-cookie").split(";")[0]});
  assert.equal(response.status,204); assert.match(response.headers.get("set-cookie"),/1970/);
});
test("updates validate optional values, names and the exact status set",()=>{
  assert.equal(updateUatSchema.safeParse({name:"   "}).success,false);
  assert.equal(updateUatSchema.safeParse({population:-1}).success,false);
  assert.equal(updateUatSchema.safeParse({population:1.5}).success,false);
  assert.equal(updateUatSchema.safeParse({hallMail:"bad"}).success,false);
  assert.equal(updateUatSchema.safeParse({petitionLink:"javascript:alert(1)"}).success,false);
  assert.equal(updateUatSchema.safeParse({slotsStatus:3}).success,false);
  for(const slotsStatus of [-1,0,1,2,4,null]) assert.equal(updateUatSchema.safeParse({slotsStatus}).success,true);
  assert.equal(updateUatSchema.safeParse({population:null,hallMail:null,petitionLink:null}).success,true);
});
test("weighted score keeps rejected and unknown statuses in the denominator",()=>{
  const groups = [-1,null,0,1,2,4].map(slotsStatus=>({countyId:1,slotsStatus,_count:{_all:1}}));
  const stats = aggregateStats(groups).get(1);
  assert.equal(stats.slotsStatusSum,6); assert.equal(stats.weightedStatusSum,7);
  assert.equal(stats.uatsOver15000Count,6); assert.equal(stats.uatsStatus4Count,1);
  assert.equal(mapCounty({...stats,_count:{uats:6}}).countyScore,30);
  assert.equal(mapCounty({...stats,uatsOver15000Count:0,_count:{uats:0}}).countyScore,0);
});
test("UAT reads and writes exclude deleted parents; statistics use >=15000",async()=>{
  prisma.uAT.findMany = async args => {assert.equal(args.where.county.deleted,false);assert.equal(args.where.deleted,false);return [];};
  prisma.uAT.findFirst = async args => {assert.equal(args.where.county.deleted,false);return null;};
  prisma.uAT.update = async args => {assert.equal(args.where.county.deleted,false);return {...args.data,id:1};};
  prisma.uAT.groupBy = async args => {assert.equal(args.where.population.gte,15000);assert.equal(args.where.county.deleted,false);assert.equal(args.where.deleted,false);return [];};
  await repository.getAllUats();await repository.getAllByCountyId(1);await repository.getUatById(1);await repository.updateUat(1,{name:"Test"});await getUatStatsByCounty(1);
});
test("any verified administrator can update a county",async()=>{
  prisma.county.update = async args => ({id:args.where.id,...args.data});
  const response = await fetch(url+"/counties/1",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer synthetic-access"},body:'{"name":"Test"}'});
  assert.equal(response.status,200);assert.equal((await response.json()).name,"Test");
});
