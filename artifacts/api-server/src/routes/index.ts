import { Router, type IRouter } from "express";
import healthRouter from "./health";
import trendyolRouter from "./trendyol";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use("/trendyol", trendyolRouter);

export default router;
