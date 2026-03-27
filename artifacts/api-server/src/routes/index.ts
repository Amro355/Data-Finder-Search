import { Router, type IRouter } from "express";
import healthRouter from "./health";
import trendyolRouter from "./trendyol";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/trendyol", trendyolRouter);

export default router;
