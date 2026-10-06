import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import workspaceRouter from "./workspace";
import adminRouter from "./admin";
import intelligenceRouter from "./intelligence";
import evidenceRouter from "./evidence";
import filesRouter from "./files";
import investigationsRouter from "./investigations";
import userRouter from "./user";
import notificationsRouter from "./notifications";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(workspaceRouter);
router.use(evidenceRouter);
router.use(filesRouter);
router.use(investigationsRouter);
router.use(userRouter);
router.use(notificationsRouter);
router.use(adminRouter);
router.use(intelligenceRouter);

export default router;
