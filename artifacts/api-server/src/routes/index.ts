import { Router, type IRouter } from "express";
import healthRouter from "./health";
import estimatesRouter from "./estimates";
import operationsRouter from "./operations";

const router: IRouter = Router();

router.use(healthRouter);
router.use(estimatesRouter);
router.use(operationsRouter);

export default router;
