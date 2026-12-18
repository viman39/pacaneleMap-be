// Isolated browser-test fixture. No real Cognito requests or database writes.
Object.assign(process.env, {
 DB_HOST:"127.0.0.1",DB_PORT:"15432",DB_NAME:"test",DB_USERNAME:"test",DB_PASSWORD:"synthetic",
 COGNITO_REGION:"eu-central-1",COGNITO_USER_POOL_ID:"eu-central-1_test",COGNITO_CLIENT_ID:"testclient",COGNITO_CLIENT_SECRET:"synthetic-secret",
 FRONTEND_ORIGIN:"http://localhost:5174",
});
const {app}=await import("../src/app.ts");
const {prisma}=await import("../src/db/prisma.ts");
const {cognitoClient}=await import("../src/integrations/cognito/cognito.client.ts");
const {accessTokenVerifier}=await import("../src/integrations/cognito/cognito.verifier.ts");
const {JwtParseError}=await import("aws-jwt-verify/error");
accessTokenVerifier.verify=async token=>{if(token!=="synthetic-access")throw new JwtParseError("Invalid");return {sub:"test-admin"};};
cognitoClient.send=async command=>{
 if(command.constructor.name==="RevokeTokenCommand")return {};
 if(command.constructor.name==="InitiateAuthCommand" && command.input.AuthParameters.PASSWORD!=="test-password")throw Object.assign(new Error("Invalid"),{name:"NotAuthorizedException"});
 return {AuthenticationResult:{AccessToken:"synthetic-access",RefreshToken:"synthetic-refresh",ExpiresIn:900,TokenType:"Bearer"}};
};
const county={id:1,name:"Județ de test",code:"TT",slug:"test",svgPath:"M0 0h100v100z",viewBox:"0 0 100 100",codeX:50,codeY:50,deleted:false,_count:{uats:2}};
const uats=[
 {id:1,countyId:1,name:"Localitate de test",siruta:1001,population:15000,slotsStatus:1,hallMail:null,petitionLink:null,svgPath:"M0 0h50v50z",isResidence:false,deleted:false},
 {id:2,countyId:1,name:"Comună de test",siruta:1002,population:14999,slotsStatus:null,hallMail:null,petitionLink:null,svgPath:"M50 0h50v50z",isResidence:false,deleted:false},
];
prisma.county.findMany=async()=>[county];
prisma.county.findFirst=async()=>county;
prisma.county.update=async({data})=>Object.assign(county,data);
prisma.uAT.findMany=async()=>uats;
prisma.uAT.groupBy=async()=>uats.filter(u=>u.population>=15000).map(u=>({countyId:1,slotsStatus:u.slotsStatus,_count:{_all:1}}));
prisma.uAT.update=async({where,data})=>Object.assign(uats.find(u=>u.id===where.id),data);
app.listen(3001,"127.0.0.1",()=>console.log("Synthetic fixture listening on 3001"));
